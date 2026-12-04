"""Built-in helpers injected into the user's globals (DESIGN.md section 8).

These are ordinary Python classes and functions. A user class or variable
with the same name simply replaces them, because they are only globals.
"""

from collections import deque


class ListNode:
    def __init__(self, val=0, next=None):
        self.val = val
        self.next = next


class TreeNode:
    def __init__(self, val=0, left=None, right=None):
        self.val = val
        self.left = left
        self.right = right


def build_list(values):
    """Build a singly linked list from values; returns the head (None if empty)."""
    head = None
    for value in reversed(list(values)):
        head = ListNode(value, head)
    return head


def build_tree(values):
    """Build a binary tree from level-order values, where None marks a missing child."""
    values = list(values)
    if not values or values[0] is None:
        return None
    root = TreeNode(values[0])
    queue = deque([root])
    i = 1
    while queue and i < len(values):
        node = queue.popleft()
        if i < len(values):
            if values[i] is not None:
                node.left = TreeNode(values[i])
                queue.append(node.left)
            i += 1
        if i < len(values):
            if values[i] is not None:
                node.right = TreeNode(values[i])
                queue.append(node.right)
            i += 1
    return root
