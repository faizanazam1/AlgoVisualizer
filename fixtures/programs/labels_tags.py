# Ticket 60: long Label names, several names on one node, two extra arrows and a self arrow from one node, a cycle, a
# binary tree under a handle, and a trie with keys of several characters.
class Node:
    def __init__(self, val):
        self.val = val
        self.next = None
        self.random = None
        self.other = None


first_node = Node(1)
second_node = Node(2)
third_node = Node(3)
first_node.next = second_node
second_node.next = third_node
third_node.next = second_node
first_node.random = third_node
first_node.other = second_node
second_node.random = second_node
current_position = first_node
slow = fast = first_node


class TreeNode:
    def __init__(self, key):
        self.key = key
        self.left = None
        self.right = None


class SearchTree:
    def __init__(self):
        self.root = None


def insert(tree, key):
    new_node = TreeNode(key)
    if tree.root is None:
        tree.root = new_node
        return
    walker = tree.root
    while True:
        if key < walker.key:
            if walker.left is None:
                walker.left = new_node
                return
            walker = walker.left
        else:
            if walker.right is None:
                walker.right = new_node
                return
            walker = walker.right


search_tree = SearchTree()
for k in [5, 3, 8, 4, 9]:
    insert(search_tree, k)


class TrieNode:
    def __init__(self):
        self.children = {}
        self.is_word = False


word_root = TrieNode()
for word in ["cartoon", "carpet", "dog", "dot"]:
    node_here = word_root
    for part in [word[:1], word[1:]]:
        if part not in node_here.children:
            node_here.children[part] = TrieNode()
        node_here = node_here.children[part]
    node_here.is_word = True
