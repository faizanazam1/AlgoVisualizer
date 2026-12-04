def at(nums, k):
    if -len(nums) <= k < len(nums):
        return nums[k]
    return None


nums = [10, 20, 30]
at(nums, 3)
at(nums, 7)
at(nums, -1)
at(nums, -9)
