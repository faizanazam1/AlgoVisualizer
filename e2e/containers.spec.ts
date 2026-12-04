// Stacks and hash maps drawn as Cards in the browser (ticket 14): a list used only with append and pop() is a stack
// whose items change as the code runs, and a dict is a hash map whose rows are its entries.
import { expect, openRunner, test } from './fixtures'

test('a list used with append and pop is a stack Card, and a dict is a hash map Card', async ({ page }) => {
  await openRunner(page)
  await page.locator('.cm-content').click()
  await page.keyboard.press('Control+A')
  await page.keyboard.insertText('stack = []\nstack.append(1)\nstack.append(2)\nstack.pop()\ncounts = {"a": 1}\n')
  await page.getByTestId('run').click()

  // Step 1 is before the list exists: no Card yet.
  await expect(page.getByTestId('step-label')).toHaveText('Step 1 of 6')
  await expect(page.getByTestId('card')).toHaveCount(0)

  // Before the first append the stack is empty and drawn as a stack.
  await page.getByTestId('step-forward').click()
  const stack = page.locator('[data-testid="card"][data-key="<module>::stack"]')
  await expect(stack).toHaveAttribute('data-view', 'stack')
  await expect(stack.getByTestId('stack-empty')).toHaveCount(1)

  // Two appends later, the top item is the last one pushed.
  await page.getByTestId('step-forward').click()
  await page.getByTestId('step-forward').click()
  await expect(stack.getByTestId('stack-item')).toHaveText(['1', '2'])
  await expect(stack.locator('[data-top="true"]')).toHaveText('2')
  await expect(stack.getByTestId('stack-top')).toHaveText('top')

  // After the pop, only the first item is left; the dict arrives on the last line as a hash map.
  await page.getByTestId('step-forward').click()
  await page.getByTestId('step-forward').click()
  await expect(stack.getByTestId('stack-item')).toHaveText(['1'])
  const counts = page.locator('[data-testid="card"][data-key="<module>::counts"]')
  await expect(counts).toHaveAttribute('data-view', 'hashMap')
  await expect(counts.getByTestId('hash-key')).toHaveText(["'a'"])
  await expect(counts.getByTestId('hash-value')).toHaveText(['1'])
})
