# gallery: 2 | Binary Search | Binary search with a ghost cell | Arrays & strings
def search(nums, target):
    lo = 0
    hi = len(nums)
    while lo < hi:
        mid = (lo + hi) // 2
        if nums[mid] < target:
            lo = mid + 1
        else:
            hi = mid
    return lo


print(search([1, 3, 5, 7], 8))
