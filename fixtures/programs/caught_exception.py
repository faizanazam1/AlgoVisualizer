def parse(text):
    try:
        return int(text)
    except ValueError:
        return -1


value = parse("x")
