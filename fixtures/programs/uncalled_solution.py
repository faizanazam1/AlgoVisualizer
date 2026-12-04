from __future__ import annotations


class Solution:
    def find(self, nums: List[int], target: int) -> int:
        return nums.index(target)

    def twoSum(self, nums: List[int], target: int) -> List[int]:
        first = self.find(nums, target - nums[0])
        return [0, first]
