"""Allowlisted BlueZ operations and a temporary agent for outbound pairing."""
import json
import re
import sys

import dbus
import dbus.service
from dbus.mainloop.glib import DBusGMainLoop
from gi.repository import GLib

BLUEZ = 'org.bluez'
ADAPTER = BLUEZ + '.Adapter1'
DEVICE = BLUEZ + '.Device1'
PROPERTIES = 'org.freedesktop.DBus.Properties'
AGENT = BLUEZ + '.Agent1'
AGENT_PATH = '/vn/dotoapp/PairAgent'


def emit(value):
    print(json.dumps(value), flush=True)


class Rejected(dbus.DBusException):
    _dbus_error_name = BLUEZ + '.Error.Rejected'


class PairAgent(dbus.service.Object):
    def __init__(self, bus, path):
        super().__init__(bus, AGENT_PATH)
        self.device = path
        self.callback = None
        self.error_callback = None

    def check(self, device):
        if device != self.device:
            raise Rejected()

    def ask(self, device, state, callback, error, code=None):
        self.check(device)
        if self.callback:
            raise Rejected()
        self.callback, self.error_callback = callback, error
        self.state = state
        emit(dict(state=state, code=code))

    @dbus.service.method(AGENT, in_signature='ou', out_signature='', async_callbacks=('callback', 'error'))
    def RequestConfirmation(self, device, passkey, callback, error):
        self.ask(device, 'confirm', callback, error, f'{int(passkey):06d}')

    @dbus.service.method(AGENT, in_signature='o', out_signature='u', async_callbacks=('callback', 'error'))
    def RequestPasskey(self, device, callback, error):
        self.ask(device, 'pin', lambda pin: callback(dbus.UInt32(int(pin))), error)

    @dbus.service.method(AGENT, in_signature='o', out_signature='s', async_callbacks=('callback', 'error'))
    def RequestPinCode(self, device, callback, error):
        self.ask(device, 'pin', callback, error)

    @dbus.service.method(AGENT, in_signature='ouq', out_signature='')
    def DisplayPasskey(self, device, passkey, _entered):
        self.check(device)
        emit(dict(state='display', code=f'{int(passkey):06d}'))

    @dbus.service.method(AGENT, in_signature='os', out_signature='')
    def DisplayPinCode(self, device, pin):
        self.check(device)
        emit(dict(state='display', code=str(pin)[:16]))

    @dbus.service.method(AGENT, in_signature='o', out_signature='', async_callbacks=('callback', 'error'))
    def RequestAuthorization(self, device, callback, error):
        self.ask(device, 'confirm', callback, error)

    @dbus.service.method(AGENT, in_signature='os', out_signature='')
    def AuthorizeService(self, device, _uuid):
        self.check(device)

    @dbus.service.method(AGENT, in_signature='', out_signature='')
    def Cancel(self):
        if self.error_callback:
            self.error_callback(Rejected())
        self.callback = self.error_callback = None

    @dbus.service.method(AGENT, in_signature='', out_signature='')
    def Release(self):
        self.Cancel()

    def receive(self, source, condition):
        line = source.readline(256)
        if not line:
            self.Cancel()
            return False
        try:
            value = json.loads(line)
            if value.get('accept') is False:
                self.Cancel()
                return True
            if not self.callback or value.get('accept') is not True:
                return True
            if self.state == 'pin':
                pin = value.get('pin', '')
                if not re.fullmatch(r'[0-9]{1,6}', pin):
                    emit(dict(state='pin'))
                    return True
                self.callback(pin)
            else:
                self.callback()
            self.callback = self.error_callback = None
        except (ValueError, TypeError, AttributeError):
            self.Cancel()
        return True


def pair(bus, path, device):
    agent = PairAgent(bus, path)
    manager = dbus.Interface(bus.get_object(BLUEZ, '/org/bluez'), BLUEZ + '.AgentManager1')
    manager.RegisterAgent(AGENT_PATH, 'KeyboardDisplay')
    loop = GLib.MainLoop()
    result = False

    def done():
        nonlocal result
        result = True
        loop.quit()

    def failed(_error=None):
        loop.quit()
        return False

    GLib.io_add_watch(sys.stdin, GLib.PRIORITY_DEFAULT, GLib.IO_IN | GLib.IO_HUP, agent.receive)
    GLib.timeout_add_seconds(54, failed)
    emit(dict(state='pairing'))
    device.Pair(reply_handler=done, error_handler=failed, timeout=52)
    loop.run()
    if result:
        try:
            dbus.Interface(bus.get_object(BLUEZ, path), PROPERTIES).Set(DEVICE, 'Trusted', dbus.Boolean(True), timeout=3)
        except dbus.DBusException:
            pass
    emit(dict(state='paired' if result else 'failed', message=None if result else 'Ghép đôi thất bại hoặc hết thời gian.'))


def run(value):
    DBusGMainLoop(set_as_default=True)
    bus = dbus.SystemBus()
    action = value['action']
    manager = dbus.Interface(bus.get_object(BLUEZ, '/', introspect=False), 'org.freedesktop.DBus.ObjectManager')
    objects = manager.GetManagedObjects(timeout=3)
    path, data = next(((path, item[ADAPTER]) for path, item in objects.items() if ADAPTER in item), (None, {}))
    devices = {p: item[DEVICE] for p, item in objects.items() if DEVICE in item and item[DEVICE].get('Adapter') == path}
    if action == 'status':
        entries = sorted(devices.values(), key=lambda item: (not item.get('Paired'), str(item.get('Alias','')).casefold()))
        emit(dict(ready=bool(path), enabled=bool(data.get('Powered')),
                  devices=[dict(address=str(item['Address']), name=str(item.get('Alias',item['Address']))[:100],
                                paired=bool(item.get('Paired')), connected=bool(item.get('Connected')),
                                icon=str(item.get('Icon',''))[:30]) for item in entries[:80]]))
        return
    if not path:
        raise ValueError('BlueZ chưa nhận bộ thu Bluetooth.')
    adapter = bus.get_object(BLUEZ, path)
    if action == 'bluetoothPower':
        dbus.Interface(adapter, PROPERTIES).Set(ADAPTER, 'Powered', dbus.Boolean(value['enabled']), timeout=4)
    elif action == 'bluetoothScan':
        interface = dbus.Interface(adapter, ADAPTER)
        interface.StartDiscovery(timeout=4)
        emit(dict(ok=True))
        loop = GLib.MainLoop()
        GLib.timeout_add_seconds(12, lambda: (loop.quit(), False)[1])
        loop.run()
        interface.StopDiscovery(timeout=4)
        return
    elif action in ('pair','connect','disconnect','forget'):
        target = next((p for p, item in devices.items() if item['Address'] == value['address']), None)
        if not target:
            raise ValueError('Hãy quét để tìm thiết bị Bluetooth trước.')
        device = dbus.Interface(bus.get_object(BLUEZ, target), DEVICE)
        if action == 'pair':
            pair(bus, target, device)
            return
        if action == 'forget':
            dbus.Interface(adapter, ADAPTER).RemoveDevice(target, timeout=5)
        elif action == 'disconnect':
            device.Disconnect(timeout=5)
        elif devices[target].get('Paired'):
            device.Connect(timeout=9)
        else:
            raise ValueError('Hãy ghép đôi thiết bị trước khi kết nối.')
    else:
        raise ValueError('Thao tác Bluetooth không hợp lệ.')
    emit(dict(ok=True))


if __name__ == '__main__':
    try:
        run(json.loads(sys.stdin.readline(2048)))
    except (dbus.DBusException, ValueError, KeyError) as error:
        message = str(error) if isinstance(error, ValueError) else 'BlueZ không thực hiện được thao tác. Kiểm tra bộ thu và thiết bị.'
        emit(dict(message=message))
        sys.exit(1)
