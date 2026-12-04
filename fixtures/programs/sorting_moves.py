nums = [3, 1, 3, 2]
for i in range(1, len(nums)):
    j = i
    while j > 0 and nums[j - 1] > nums[j]:
        nums[j - 1], nums[j] = nums[j], nums[j - 1]
        j -= 1
nums.insert(1, nums.pop())
print(nums)
