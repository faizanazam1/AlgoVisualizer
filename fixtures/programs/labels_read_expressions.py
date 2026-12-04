def pick(nums, i):
    a = nums[i * 2 // 3]
    b = nums[min(i, 3)]
    return a + b


nums = [10, 20, 30, 40, 50]
print(pick(nums, 4))
