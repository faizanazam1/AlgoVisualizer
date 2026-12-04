def search(nums, target):
    lo, hi = 0, len(nums)
    while lo < hi:
        if nums[lo + (hi - lo) // 2] < target:
            lo = lo + (hi - lo) // 2 + 1
        else:
            hi = lo + (hi - lo) // 2
    return lo


print(search([1, 3, 5, 7], 8))
