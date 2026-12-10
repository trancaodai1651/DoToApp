import hashlib
from io import BytesIO
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest

from receive import receive


class Mirror(unittest.TestCase):
    def test_acknowledges_only_verified_objects(self):
        with TemporaryDirectory() as folder:
            root=Path(folder)
            payload=b'doto-pitr-fixture'
            name='00000001000000000000000A.gz'
            key=f'production {name} {len(payload)} {hashlib.sha256(payload).hexdigest()}'
            self.assertEqual(receive('has '+key,BytesIO(),root),'missing')
            with self.assertRaises(ValueError):
                receive('put '+key,BytesIO(payload[:-1]),root)
            self.assertEqual(receive('has '+key,BytesIO(),root),'missing')
            self.assertEqual(receive('put '+key,BytesIO(payload),root),'stored')
            self.assertEqual(receive('has '+key,BytesIO(),root),'present')
            self.assertEqual(receive('put '+key,BytesIO(payload),root),'present')
            tampered=key[:-64]+'0'*64
            with self.assertRaises(ValueError):
                receive('put '+tampered,BytesIO(payload),root)
            self.assertEqual((root/'production/wal'/name).read_bytes(),payload)
            self.assertFalse(list(root.rglob('.incoming-*')))

    def test_rejects_names_outside_the_archive_namespaces(self):
        with TemporaryDirectory() as folder:
            for invalid in ('has production ../file 1 ','has other 00000002.history.gz 1 '):
                with self.assertRaises(ValueError):
                    receive(invalid+'0'*64,BytesIO(),Path(folder))


if __name__=='__main__':
    unittest.main()
