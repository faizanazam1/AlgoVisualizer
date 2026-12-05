# Ticket 77: a LinkedList object with head, tail and size. Its caption shows the size, and both ends are tags:
# `.head` on the first node and `.tail` on the last one (D104).
class Node:
    def __init__(self, value):
        self.value = value
        self.next = None


class LinkedList:
    def __init__(self):
        self.head = None
        self.tail = None
        self.size = 0

    def push(self, value):
        node = Node(value)
        if self.tail is None:
            self.head = node
        else:
            self.tail.next = node
        self.tail = node
        self.size += 1


queue = LinkedList()
queue.push(1)
queue.push(2)
queue.push(3)
print(queue.size)
