"""Bluetooth audio receiver (A2DP sink) with an administrator-approved, time-limited pairing window."""
import json
import re
import signal
import sys
import time

AUDIO_SOURCE = '0000110a-0000-1000-8000-00805f9b34fb'
A2DP_SINK = '0000110b-0000-1000-8000-00805f9b34fb'
HANDS_FREE = '0000111e-0000-1000-8000-00805f9b34fb'
# Audio Source/Sink, A2DP and AVRCP: the only services a phone may open during the window.
AUDIO_SERVICES = frozenset('0000%s-0000-1000-8000-00805f9b34fb' % code for code in ('110a', '110b', '110c', '110d', '110e', '110f'))
WINDOW_SECONDS = (30, 300)
CONFIRM_SECONDS = 40
NAME = re.compile(r'[A-Za-z0-9][A-Za-z0-9 ._-]{0,30}')
ADDRESS = re.compile(r'(?:[A-F0-9]{2}:){5}[A-F0-9]{2}')


def emit(value):
    print(json.dumps(value, ensure_ascii=False), flush=True)


def window_seconds(value):
    if type(value) is not int or not WINDOW_SECONDS[0] <= value <= WINDOW_SECONDS[1]:
        raise ValueError('Thời gian ghép đôi phải từ %d đến %d giây.' % WINDOW_SECONDS)
    return value


def receiver_name(value):
    if not isinstance(value, str) or not NAME.fullmatch(value):
        raise ValueError('Tên quảng bá chỉ gồm chữ, số, khoảng trắng, dấu chấm, gạch và tối đa 31 ký tự.')
    return value


def uuids(item):
    return {str(uuid).lower() for uuid in item.get('UUIDs', [])}


def receiver_devices(devices):
    """Paired devices that can send audio to this machine (phones, tablets, computers)."""
    rows = [dict(address=str(item['Address']), name=str(item.get('Alias', item['Address']))[:100],
                 connected=bool(item.get('Connected')), trusted=bool(item.get('Trusted')))
            for item in devices.values() if item.get('Paired') and AUDIO_SOURCE in uuids(item)]
    return sorted(rows, key=lambda row: (not row['connected'], row['name'].casefold()))[:40]


def service_allowed(approved, device, uuid):
    return device in approved and str(uuid).lower() in AUDIO_SERVICES


def adapter_status(data, devices):
    return dict(ready=True, powered=bool(data.get('Powered')), name=str(data.get('Alias', ''))[:40],
                discoverable=bool(data.get('Discoverable')), pairable=bool(data.get('Pairable')),
                sink=A2DP_SINK in uuids(data), handsFree=HANDS_FREE in uuids(data), devices=receiver_devices(devices))


def main():
    import dbus
    import dbus.service
    from dbus.mainloop.glib import DBusGMainLoop
    from gi.repository import GLib

    BLUEZ = 'org.bluez'
    ADAPTER = BLUEZ + '.Adapter1'
    DEVICE = BLUEZ + '.Device1'
    PROPERTIES = 'org.freedesktop.DBus.Properties'
    AGENT = BLUEZ + '.Agent1'
    AGENT_PATH = '/vn/dotoapp/ReceiverAgent'

    class Rejected(dbus.DBusException):
        _dbus_error_name = BLUEZ + '.Error.Rejected'

    DBusGMainLoop(set_as_default=True)
    bus = dbus.SystemBus()

    def inventory():
        manager = dbus.Interface(bus.get_object(BLUEZ, '/', introspect=False), 'org.freedesktop.DBus.ObjectManager')
        objects = manager.GetManagedObjects(timeout=3)
        path, data = next(((p, item[ADAPTER]) for p, item in sorted(objects.items()) if ADAPTER in item), (None, {}))
        devices = {p: item[DEVICE] for p, item in objects.items() if DEVICE in item and item[DEVICE].get('Adapter') == path}
        return path, data, devices

    def adapter_set(path, name, value):
        dbus.Interface(bus.get_object(BLUEZ, path), PROPERTIES).Set(ADAPTER, name, value, timeout=4)

    def describe(device):
        try:
            item = dbus.Interface(bus.get_object(BLUEZ, device), PROPERTIES).GetAll(DEVICE, timeout=3)
            return dict(name=str(item.get('Alias', item.get('Address', '')))[:100], address=str(item.get('Address', '')))
        except dbus.DBusException:
            return dict(name='Thiết bị Bluetooth', address='')

    class ReceiverAgent(dbus.service.Object):
        """Default agent only while the window is open. Every pairing needs the administrator's confirmation."""

        def __init__(self, window):
            super().__init__(bus, AGENT_PATH)
            self.window = window
            self.pending = None
            self.approved = set()

        def ask(self, device, callback, error, code=None):
            if self.pending or self.window.closing:
                raise Rejected()
            timer = GLib.timeout_add_seconds(CONFIRM_SECONDS, self.expire)
            self.pending = (device, callback, error, timer)
            emit(dict(state='confirm', code=code, device=describe(device)))

        def expire(self):
            self.answer(False, expired=True)
            return False

        def answer(self, accept, expired=False):
            if not self.pending:
                return
            device, callback, error, timer = self.pending
            self.pending = None
            if not expired:
                GLib.source_remove(timer)
            if accept:
                self.approved.add(device)
                callback()
                emit(dict(state='pairing', device=describe(device)))
            else:
                error(Rejected())
                emit(dict(state='open'))

        @dbus.service.method(AGENT, in_signature='ou', out_signature='', async_callbacks=('callback', 'error'))
        def RequestConfirmation(self, device, passkey, callback, error):
            self.ask(device, callback, error, f'{int(passkey):06d}')

        @dbus.service.method(AGENT, in_signature='o', out_signature='', async_callbacks=('callback', 'error'))
        def RequestAuthorization(self, device, callback, error):
            self.ask(device, callback, error)

        @dbus.service.method(AGENT, in_signature='o', out_signature='s')
        def RequestPinCode(self, _device):
            raise Rejected()

        @dbus.service.method(AGENT, in_signature='o', out_signature='u')
        def RequestPasskey(self, _device):
            raise Rejected()

        @dbus.service.method(AGENT, in_signature='ouq', out_signature='')
        def DisplayPasskey(self, _device, _passkey, _entered):
            pass

        @dbus.service.method(AGENT, in_signature='os', out_signature='')
        def DisplayPinCode(self, _device, _pin):
            raise Rejected()

        @dbus.service.method(AGENT, in_signature='os', out_signature='')
        def AuthorizeService(self, device, uuid):
            if not service_allowed(self.approved, device, uuid):
                raise Rejected()

        @dbus.service.method(AGENT, in_signature='', out_signature='')
        def Cancel(self):
            if self.pending:
                GLib.source_remove(self.pending[3])
                self.pending = None
                emit(dict(state='open'))

        @dbus.service.method(AGENT, in_signature='', out_signature='')
        def Release(self):
            self.pending = None

    class Window:
        def __init__(self, path, seconds):
            self.path, self.seconds, self.closing, self.done = path, seconds, False, False
            self.loop = GLib.MainLoop()
            self.agent = ReceiverAgent(self)
            self.manager = dbus.Interface(bus.get_object(BLUEZ, '/org/bluez'), BLUEZ + '.AgentManager1')

        def run(self):
            # BlueZ ends discovery and pairing by itself even if this process is killed.
            adapter_set(self.path, 'Powered', dbus.Boolean(True))
            adapter_set(self.path, 'DiscoverableTimeout', dbus.UInt32(self.seconds + 5))
            adapter_set(self.path, 'PairableTimeout', dbus.UInt32(self.seconds + 5))
            self.manager.RegisterAgent(AGENT_PATH, 'DisplayYesNo')
            self.manager.RequestDefaultAgent(AGENT_PATH)
            adapter_set(self.path, 'Pairable', dbus.Boolean(True))
            adapter_set(self.path, 'Discoverable', dbus.Boolean(True))
            bus.add_signal_receiver(self.changed, 'PropertiesChanged', PROPERTIES, BLUEZ, path_keyword='device')
            GLib.io_add_watch(sys.stdin, GLib.PRIORITY_DEFAULT, GLib.IO_IN | GLib.IO_HUP, self.receive)
            GLib.timeout_add_seconds(self.seconds, lambda: self.finish('expired'))
            try:
                from gi.repository import GLibUnix
                signal_add = GLibUnix.signal_add
            except ImportError:
                signal_add = GLib.unix_signal_add
            for number in (signal.SIGTERM, signal.SIGINT):
                signal_add(GLib.PRIORITY_HIGH, number, lambda: self.finish('closed'))
            emit(dict(state='open', until=int(time.time()) + self.seconds))
            self.loop.run()

        def changed(self, interface, values, _invalid, device=None):
            if interface != DEVICE or not values.get('Paired') or device not in self.agent.approved or self.closing:
                return
            try:
                dbus.Interface(bus.get_object(BLUEZ, device), PROPERTIES).Set(DEVICE, 'Trusted', dbus.Boolean(True), timeout=3)
            except dbus.DBusException:
                pass
            emit(dict(state='paired', device=describe(device)))
            # Keep the agent briefly so the phone can open A2DP before the window closes. Trusted devices reconnect without it.
            self.closing = True
            GLib.timeout_add_seconds(6, lambda: self.finish('paired'))

        def receive(self, source, _condition):
            line = source.readline(256)
            if not line:
                return self.finish('closed')
            try:
                value = json.loads(line)
            except ValueError:
                return True
            if value.get('close') is True:
                return self.finish('closed')
            if isinstance(value.get('accept'), bool):
                self.agent.answer(value['accept'])
            return True

        def finish(self, state):
            if self.done:
                return False
            self.done = True
            if self.agent.pending:
                self.agent.answer(False)
            for name in ('Discoverable', 'Pairable'):
                try:
                    adapter_set(self.path, name, dbus.Boolean(False))
                except dbus.DBusException:
                    pass
            try:
                self.manager.UnregisterAgent(AGENT_PATH)
            except dbus.DBusException:
                pass
            emit(dict(state=state))
            self.loop.quit()
            return False

    value = json.loads(sys.stdin.readline(2048))
    action = value.get('action')
    path, data, devices = inventory()
    if action == 'status':
        emit(adapter_status(data, devices) if path else dict(ready=False, devices=[]))
        return
    if not path:
        raise ValueError('BlueZ chưa nhận bộ thu Bluetooth.')
    if action == 'setup':
        adapter_set(path, 'Alias', receiver_name(value.get('name')))
        adapter_set(path, 'Discoverable', dbus.Boolean(False))
        adapter_set(path, 'Pairable', dbus.Boolean(False))
        for _ in range(20):
            if A2DP_SINK in uuids(inventory()[1]):
                break
            time.sleep(0.5)
        _, data, devices = inventory()
        emit(adapter_status(data, devices))
        if A2DP_SINK not in uuids(data):
            raise ValueError('PipeWire chưa đăng ký vai trò nhận A2DP. Kiểm wireplumber.service.')
        return
    if action == 'open':
        seconds = window_seconds(value.get('seconds'))
        if A2DP_SINK not in uuids(data):
            raise ValueError('Máy chưa bật nhận âm thanh Bluetooth. Chạy infra/media/bluetooth-receiver.sh trên máy này.')
        Window(path, seconds).run()
        return
    if action in ('disconnect', 'forget'):
        address = value.get('address')
        target = next((p for p, item in devices.items() if isinstance(address, str) and ADDRESS.fullmatch(address)
                       and item['Address'] == address and AUDIO_SOURCE in uuids(item) and item.get('Paired')), None)
        if not target:
            raise ValueError('Không tìm thấy thiết bị phát đã ghép đôi.')
        if action == 'forget':
            dbus.Interface(bus.get_object(BLUEZ, path), ADAPTER).RemoveDevice(target, timeout=5)
        else:
            dbus.Interface(bus.get_object(BLUEZ, target), DEVICE).Disconnect(timeout=5)
        emit(dict(ok=True))
        return
    raise ValueError('Thao tác nhận Bluetooth không hợp lệ.')


if __name__ == '__main__':
    try:
        main()
    except ValueError as error:
        emit(dict(message=str(error)))
        sys.exit(1)
    except Exception as error:  # dbus.DBusException is imported lazily so the pure helpers stay testable.
        if type(error).__module__.split('.')[0] != 'dbus':
            raise
        emit(dict(message='BlueZ không thực hiện được thao tác. Kiểm tra bộ thu Bluetooth.'))
        sys.exit(1)
