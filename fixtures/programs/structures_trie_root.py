class TrieNode:
    def __init__(self):
        self.children = {}
        self.is_word = False


root = TrieNode()
node = root
for ch in "ab":
    node.children[ch] = TrieNode()
    node = node.children[ch]
node.is_word = True
root.children["c"] = TrieNode()
