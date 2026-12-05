# Ticket 77: a LinkedList object holds the chain through `head`. It is drawn as a linked list (captioned LinkedList),
# its `head` is a tag on the first node, and the variables that walk the chain label nodes as usual (D104).
class Node:
    def __init__(self, value):
        self.value = value
        self.next = None


class LinkedList:
    def __init__(self):
        self.head = None

    def append(self, value):
        new_node = Node(value)
        if self.head is None:
            self.head = new_node
            return
        current = self.head
        while current.next is not None:
            current = current.next
        current.next = new_node

    def to_list(self):
        items = []
        current = self.head
        while current is not None:
            items.append(current.value)
            current = current.next
        return items


lst = LinkedList()
for value in [38, 12, 45, 7]:
    lst.append(value)
print(lst.to_list())
