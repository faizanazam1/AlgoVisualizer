def window(nums, i, n):
    total = 0
    for j in range(i, n):
        total += nums[j]
    return total


print(window([3, 1, 4, 1, 5], 2, 5))
