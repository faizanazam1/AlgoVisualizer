nums = [4, 1, 3]


def total_of():
    total = 0
    for i in range(len(nums)):
        total += nums[i]
    return total


def shadowed():
    nums = [7, 8]
    total = 0
    for i in range(len(nums)):
        total += nums[i]
    return total


print(total_of())
print(shadowed())
