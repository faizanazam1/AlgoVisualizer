class Pair:
    def __init__(self, val):
        self.val = val
        self.first = None
        self.second = None


root = Pair(1)
root.first = Pair(2)
root.second = Pair(3)
root.first.first = Pair(4)
