# Ticket 70: a dict made only to be returned, and passed straight to print, does not pull `stack` into a dict
# Structure. A returned dict the caller binds (`res`) still holds `items` as one Structure (D28).
def build():
    stack = []
    stack.append(1)
    stack.append(2)
    stack.pop()
    return {"stack": stack}


def keep():
    items = [1, 2]
    return {"items": items}


print(build())
res = keep()
print(res)
