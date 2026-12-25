"""python tests/voice_test.py: how a voice script is read. No model needed."""
import os, sys
sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "plugins", "first-cut", "scripts"))
from voice import lines, said, shown, split

assert lines("# note\n\nOne.\n  Two. \n") == ["One.", "Two."]
assert split("So. [0.4] Why?") == ["So.", 0.4, "Why?"]
assert split("No pause") == ["No pause"]
assert said("Ask {Nguyen|win} now") == "Ask win now"
assert shown("Ask {Nguyen|win} [0.5] now") == "Ask Nguyen now"
assert split("Ask {Nguyen|win} [0.5] now") == ["Ask win", 0.5, "now"]
print("ok")
