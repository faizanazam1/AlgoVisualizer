class Link:
    def __init__(self, data, successor=None):
        self.data = data
        self.successor = successor


head = Link(1, Link(2, Link(3)))
print(head.data)
