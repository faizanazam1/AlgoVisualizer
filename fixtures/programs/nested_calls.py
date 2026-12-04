def double(n):
    return n * 2


def add_doubled(a, b):
    total = double(a) + double(b)
    return total


result = add_doubled(3, 4)
print("result", result)
