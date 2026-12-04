# Ticket 71: a general program written without the app in mind (typing, a dataclass, a linked list, a heap of records,
# Counter and defaultdict, grid DP, memoized recursion).
import heapq
from collections import Counter, defaultdict
from dataclasses import dataclass, field
from typing import Dict, List, Optional, Tuple


@dataclass(order=True)
class Task:
    priority: int
    name: str = field(compare=False)


class ListNode:
    def __init__(self, val: int, next: Optional["ListNode"] = None):
        self.val = val
        self.next = next


def build_list(values: List[int]) -> Optional[ListNode]:
    head: Optional[ListNode] = None
    for v in reversed(values):
        head = ListNode(v, head)
    return head


def reverse_list(head: Optional[ListNode]) -> Optional[ListNode]:
    prev = None
    curr = head
    while curr:
        nxt = curr.next
        curr.next = prev
        prev = curr
        curr = nxt
    return prev


def to_python_list(head: Optional[ListNode]) -> List[int]:
    out = []
    while head:
        out.append(head.val)
        head = head.next
    return out


def merge_intervals(intervals: List[List[int]]) -> List[List[int]]:
    intervals.sort(key=lambda x: x[0])
    merged: List[List[int]] = []
    for start, end in intervals:
        if merged and start <= merged[-1][1]:
            merged[-1][1] = max(merged[-1][1], end)
        else:
            merged.append([start, end])
    return merged


def two_sum(nums: List[int], target: int) -> Optional[Tuple[int, int]]:
    seen: Dict[int, int] = {}
    for i, x in enumerate(nums):
        if target - x in seen:
            return seen[target - x], i
        seen[x] = i
    return None


def schedule(tasks: List[Task]) -> List[str]:
    heap = list(tasks)
    heapq.heapify(heap)
    order = []
    while heap:
        task = heapq.heappop(heap)
        order.append(task.name)
    return order


def word_stats(text: str) -> Dict[str, object]:
    words = text.lower().split()
    counts = Counter(words)
    by_length: Dict[int, List[str]] = defaultdict(list)
    for w in counts:
        by_length[len(w)].append(w)
    return {"total": len(words), "top": counts.most_common(2), "by_length": dict(by_length)}


def count_paths(grid: List[List[int]]) -> int:
    rows, cols = len(grid), len(grid[0])
    dp = [[0] * cols for _ in range(rows)]
    dp[0][0] = 1
    for r in range(rows):
        for c in range(cols):
            if grid[r][c] == 1:
                dp[r][c] = 0
                continue
            if r > 0:
                dp[r][c] += dp[r - 1][c]
            if c > 0:
                dp[r][c] += dp[r][c - 1]
    return dp[-1][-1]


memo: Dict[int, int] = {}


def fib(n: int) -> int:
    if n < 2:
        return n
    if n in memo:
        return memo[n]
    memo[n] = fib(n - 1) + fib(n - 2)
    return memo[n]


def main() -> None:
    head = build_list([1, 2, 3, 4])
    print("reversed:", to_python_list(reverse_list(head)))
    print("merged:", merge_intervals([[1, 3], [8, 10], [2, 6], [15, 18]]))
    print("two sum:", two_sum([2, 7, 11, 15], 9))
    print("schedule:", schedule([Task(3, "write"), Task(1, "plan"), Task(2, "test")]))
    print("stats:", word_stats("the cat and the hat and the bat"))
    print("paths:", count_paths([[0, 0, 0], [0, 1, 0], [0, 0, 0]]))
    print("fib(10):", fib(10))


main()
