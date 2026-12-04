class Box:
    def __init__(self, n):
        self.total = total(n)


def total(n):
    if n == 0:
        return 0
    return n + total(n - 1)


def make(n):
    return Box(n)


print(make(2).total)
