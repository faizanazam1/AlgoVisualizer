class DNode:
    def __init__(self, val):
        self.val = val
        self.next = None
        self.prev = None


a = DNode(1)
b = DNode(2)
a.next = b
b.prev = a
print(b.prev.val)
