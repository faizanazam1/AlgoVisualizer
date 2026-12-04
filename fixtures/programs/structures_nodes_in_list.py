class Node:
    def __init__(self, val):
        self.val = val
        self.next = None


first = Node(1)
second = Node(2)
first.next = second
nodes = [first, second]
