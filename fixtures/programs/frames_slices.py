def total(nums):
    if not nums:
        return 0
    head = nums[0]
    rest = nums[1:]
    return head + total(rest)


print(total([3, 1, 4]))
