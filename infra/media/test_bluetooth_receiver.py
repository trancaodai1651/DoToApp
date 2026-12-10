import importlib.util
from pathlib import Path
import unittest

spec = importlib.util.spec_from_file_location('bluetooth_receiver', Path(__file__).with_name('bluetooth-receiver.py'))
receiver = importlib.util.module_from_spec(spec)
spec.loader.exec_module(receiver)

PHONE = dict(Address='AA:BB:CC:DD:EE:0F', Alias='Điện thoại mẫu', Paired=True, Trusted=True, Connected=False,
             UUIDs=[receiver.AUDIO_SOURCE, '0000110e-0000-1000-8000-00805f9b34fb'])
SPEAKER = dict(Address='30:A1:7C:00:00:01', Alias='Loa mẫu', Paired=True, Connected=True,
               UUIDs=['0000110B-0000-1000-8000-00805F9B34FB'])


class Receiver(unittest.TestCase):
    def test_window_is_bounded(self):
        self.assertEqual(receiver.window_seconds(120), 120)
        for value in (29, 301, 0, -1, 120.0, '120', True, None):
            with self.assertRaises(ValueError):
                receiver.window_seconds(value)

    def test_name_is_plain_text(self):
        self.assertEqual(receiver.receiver_name('IGAM3 M1 A'), 'IGAM3 M1 A')
        for value in ('', ' IGAM3', 'x' * 32, 'IGAM3"}', 'IGAM3\nM1', None):
            with self.assertRaises(ValueError):
                receiver.receiver_name(value)

    def test_lists_only_paired_audio_sources(self):
        stranger = dict(PHONE, Address='AA:BB:CC:DD:EE:10', Paired=False)
        rows = receiver.receiver_devices({'/p': PHONE, '/s': SPEAKER, '/x': stranger,
                                          '/c': dict(PHONE, Address='AA:BB:CC:DD:EE:11', Alias='Máy tính mẫu', Connected=True)})
        self.assertEqual([row['name'] for row in rows], ['Máy tính mẫu', 'Điện thoại mẫu'])
        self.assertEqual(rows[1], dict(address='AA:BB:CC:DD:EE:0F', name='Điện thoại mẫu', connected=False, trusted=True))

    def test_services_only_for_approved_devices(self):
        approved = {'/org/bluez/hci0/dev_AA'}
        self.assertTrue(receiver.service_allowed(approved, '/org/bluez/hci0/dev_AA', '0000110D-0000-1000-8000-00805F9B34FB'))
        self.assertFalse(receiver.service_allowed(approved, '/org/bluez/hci0/dev_BB', '0000110d-0000-1000-8000-00805f9b34fb'))
        # Hands-free and file transfer stay closed even for the approved phone.
        self.assertFalse(receiver.service_allowed(approved, '/org/bluez/hci0/dev_AA', '0000111e-0000-1000-8000-00805f9b34fb'))
        self.assertFalse(receiver.service_allowed(approved, '/org/bluez/hci0/dev_AA', '00001105-0000-1000-8000-00805f9b34fb'))

    def test_status_reports_sink_role(self):
        adapter = dict(Powered=True, Alias='IGAM3 M1 A', Discoverable=False, Pairable=False,
                       UUIDs=[receiver.A2DP_SINK, '0000111f-0000-1000-8000-00805f9b34fb'])
        value = receiver.adapter_status(adapter, {'/p': PHONE})
        self.assertTrue(value['sink'])
        self.assertFalse(value['handsFree'])
        self.assertEqual(value['name'], 'IGAM3 M1 A')
        self.assertEqual(len(value['devices']), 1)
        self.assertFalse(receiver.adapter_status(dict(adapter, UUIDs=[]), {})['sink'])


if __name__ == '__main__':
    unittest.main()
