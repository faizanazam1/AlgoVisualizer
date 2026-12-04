class ListNode:
    def __init__(self, val, next=None):
        self.val = val
        self.next = next


tail = ListNode(3)
head_a = ListNode(1, ListNode(2, tail))
head_b = ListNode(9, tail)
print("done")
