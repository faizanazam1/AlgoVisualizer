def walk(nums, i, total):
    if i == len(nums):
        return total
    total = total + nums[i]
    return walk(nums, i + 1, total)


print(walk([4, 5, 6], 0, 0))
