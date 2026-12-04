class Rose:
    def __init__(self, val):
        self.val = val
        self.children = []


def add(parent, val):
    child = Rose(val)
    parent.children.append(child)
    return child


root = Rose(1)
a = add(root, 2)
add(a, 3)
add(a, 4)
b = add(root, 5)
add(b, 6)
add(root, 7)
