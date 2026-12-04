def drop_front(s):
    i = 0
    while i < 3:
        if s[i] == "a":
            s = s[1:]
        i += 1
    return s


label = "banana"
print(drop_front(label), label)
