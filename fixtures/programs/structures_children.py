class TreeNode:
    def __init__(self, val):
        self.val = val
        self.children = []


root = TreeNode(1)
root.children.append(TreeNode(2))
root.children.append(TreeNode(3))
