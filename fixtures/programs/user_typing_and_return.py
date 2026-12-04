# Ticket 70: a program from the user, with typing imports and a function returning a dict that wraps its stack.
from collections import deque
from typing import Dict, List, Optional, Tuple


def bubble_sort_trace(arr: List[int]) -> List[int]:
    """Adjacent swaps and early exit on already-sorted arrays."""
    nums = arr[:]
    n = len(nums)
    for i in range(n):
        swapped = False
        for j in range(0, n - i - 1):
            if nums[j] > nums[j + 1]:
                nums[j], nums[j + 1] = nums[j + 1], nums[j]
                swapped = True
        if not swapped:
            break
    return nums


def partition_lomuto(arr: List[int], low: int, high: int) -> int:
    """In-place partition with pivot at high; good for pointer/swap highlights."""
    pivot = arr[high]
    store_idx = low
    for curr in range(low, high):
        if arr[curr] <= pivot:
            arr[store_idx], arr[curr] = arr[curr], arr[store_idx]
            store_idx += 1
    arr[store_idx], arr[high] = arr[high], arr[store_idx]
    return store_idx


def quicksort_inplace(arr: List[int], low: int = 0, high: Optional[int] = None) -> List[int]:
    """Recursive divide-and-conquer with call-stack depth."""
    if high is None:
        high = len(arr) - 1
    if low < high:
        pivot_idx = partition_lomuto(arr, low, high)
        quicksort_inplace(arr, low, pivot_idx - 1)
        quicksort_inplace(arr, pivot_idx + 1, high)
    return arr


def binary_search_bounds(sorted_nums: List[int], target: int) -> Tuple[int, int]:
    """Low/mid/high window updates and iteration count."""
    low, high = 0, len(sorted_nums) - 1
    steps = 0
    while low <= high:
        steps += 1
        mid = low + (high - low) // 2
        if sorted_nums[mid] == target:
            return mid, steps
        if sorted_nums[mid] < target:
            low = mid + 1
        else:
            high = mid - 1
    return -1, steps


def simulate_stack_and_queue(commands: List[Tuple[str, int]]) -> Dict[str, List[int]]:
    """LIFO stack vs FIFO queue operations."""
    stack: List[int] = []
    queue: deque[int] = deque()
    for op, val in commands:
        if op == "push_stack":
            stack.append(val)
        elif op == "pop_stack" and stack:
            stack.pop()
        elif op == "enqueue":
            queue.append(val)
        elif op == "dequeue" and queue:
            queue.popleft()
    return {"stack": stack, "queue": list(queue)}


def bfs_shortest_path(graph: Dict[str, List[str]], start: str, goal: str) -> List[str]:
    """Queue frontier, visited set, and parent reconstruction."""
    if start == goal:
        return [start]
    visited = {start}
    parent: Dict[str, Optional[str]] = {start: None}
    frontier = deque([start])

    while frontier:
        node = frontier.popleft()
        for neighbor in graph.get(node, []):
            if neighbor not in visited:
                visited.add(neighbor)
                parent[neighbor] = node
                if neighbor == goal:
                    path: List[str] = []
                    curr: Optional[str] = goal
                    while curr is not None:
                        path.append(curr)
                        curr = parent[curr]
                    return path[::-1]
                frontier.append(neighbor)
    return []


if __name__ == "__main__":
    sample = [38, 12, 84, 29, 45, 7, 63, 19, 52, 31]
    print("Bubble sorted:", bubble_sort_trace(sample))

    qs_data = [44, 10, 75, 23, 91, 5, 36, 58]
    print("Quick sorted:", quicksort_inplace(qs_data))

    sorted_vals = [3, 8, 15, 22, 34, 47, 59, 68, 81, 95]
    print("Binary search (68):", binary_search_bounds(sorted_vals, 68))
    print("Binary search (100):", binary_search_bounds(sorted_vals, 100))

    ops = [
        ("push_stack", 10), ("push_stack", 20), ("enqueue", 1),
        ("enqueue", 2), ("pop_stack", 0), ("dequeue", 0), ("push_stack", 30),
    ]
    print("Stack & Queue:", simulate_stack_and_queue(ops))

    adj_graph = {
        "A": ["B", "C"],
        "B": ["A", "D", "E"],
        "C": ["A", "F"],
        "D": ["B"],
        "E": ["B", "F", "G"],
        "F": ["C", "E", "G"],
        "G": ["E", "F"],
    }
    print("BFS path A -> G:", bfs_shortest_path(adj_graph, "A", "G"))
