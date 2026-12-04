from dataclasses import dataclass


@dataclass
class Config:
    name: str
    sizes: list


class Slot:
    __slots__ = ("key", "items")

    def __init__(self, key):
        self.key = key
        self.items = {}


class LRUCache:
    def __init__(self, capacity):
        self.capacity = capacity
        self.cache = {}
        self.order = []

    def put(self, key, value):
        self.cache[key] = value
        self.order.append(key)


config = Config("demo", [3, 1])
slot = Slot("a")
slot.items["x"] = 1
cache = LRUCache(2)
cache.put("a", 1)
