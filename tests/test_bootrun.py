import os
import signal
import subprocess
import sys
import tempfile
import time
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(os.path.realpath(__file__)), "..", "helpers"))

import bootrun


class BootRunTests(unittest.TestCase):
    def setUp(self):
        self.folder = tempfile.TemporaryDirectory()
        self.addCleanup(self.folder.cleanup)
        self.launcher = os.path.join(self.folder.name, "launcher")
        with open(self.launcher, "w") as stream:
            stream.write('#!/bin/bash\nexec bash -c "$*; code=\\$?; exit \\$code"\n')
        os.chmod(self.launcher, 0o755)

    def test_reports_exit_code_and_usage(self):
        for command, code in (("true && true", 0), ("false && true", 1), ("exit 7", 7)):
            result = bootrun.run(self.folder.name, command, self.launcher, 10)
            self.assertEqual(result["code"], code)
            self.assertGreater(result["before"], 0)

    def test_gives_up_without_a_marker(self):
        self.assertIsNone(bootrun.run(self.folder.name, "true", "/usr/bin/true", 0.5)["code"])

    def test_interrupt_and_hangup_are_recorded(self):
        for number in (signal.SIGINT, signal.SIGHUP):
            marker = os.path.join(self.folder.name, f"exit-{int(number)}")
            process = subprocess.Popen(
                ["bash", "-c", bootrun.wrap("echo ready; sleep 20", marker) + "; true"],
                stdout=subprocess.PIPE, start_new_session=True)
            process.stdout.readline()
            time.sleep(0.3)
            os.killpg(process.pid, number)
            process.wait(5)
            process.stdout.close()
            self.assertEqual(bootrun.wait_for(marker, 5), 130)


if __name__ == "__main__":
    unittest.main()
