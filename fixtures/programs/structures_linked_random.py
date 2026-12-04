class RNode:
    def __init__(self, val):
        self.val = val
        self.next = None
        self.random = None


a = RNode(1)
b = RNode(2)
a.next = b
a.random = b
b.random = a
print(a.random.val)
