import type { MediaAct } from '../core/intents'

const KEYS: Record<Exclude<MediaAct, number>, [code: number, times: number]> = {
  mute: [173, 1], down: [174, 5], up: [175, 5], next: [176, 1], previous: [177, 1], pause: [179, 1]
}

/** Presses the media keys of the keyboard; one press of the volume keys is two percent. */
export function mediaScript(act: MediaAct): string {
  const press = (code: number, times: number) => (times > 0 ? `1..${times} | ForEach-Object { $s.SendKeys([string][char]${code}) }` : '')
  const steps = typeof act === 'number'
    ? [press(174, 50), press(175, Math.round(Math.min(100, Math.max(0, act)) / 2))]
    : [press(...KEYS[act])]
  return ['$s = New-Object -ComObject WScript.Shell', ...steps].filter(Boolean).join('; ')
}

/** Names Windows gives to the buttons of its calculator; they do not depend on the language. */
const BUTTONS: Record<string, string> = {
  ...Object.fromEntries(Array.from({ length: 10 }, (_, i) => [String(i), `num${i}Button`])),
  '.': 'decimalSeparatorButton', '+': 'plusButton', '-': 'minusButton', '*': 'multiplyButton', '/': 'divideButton', '=': 'equalButton', sqrt: 'squareRootButton', sqr: 'xpower2Button'
}

/** Opens the calculator, or takes the one that is open, and presses its buttons without touching the keyboard or the mouse. */
export function sumScript(keys: string[]): string {
  const ids = keys.map(k => BUTTONS[k])
  if (ids.some(id => !id)) throw new Error('No such button')
  return `
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName UIAutomationClient, UIAutomationTypes
$A = [System.Windows.Automation.AutomationElement]; $S = [System.Windows.Automation.TreeScope]
function By($p, $v) { New-Object System.Windows.Automation.PropertyCondition($p, $v) }
function Find-Button($w, $id) { $w.FindFirst($S::Descendants, (By $A::AutomationIdProperty $id)) }
function Find-Calculator {
  foreach ($w in $A::RootElement.FindAll($S::Children, (By $A::ClassNameProperty 'ApplicationFrameWindow'))) {
    if (Find-Button $w 'num1Button') { return $w }
  }
}
$w = Find-Calculator
if (-not $w) {
  Start-Process 'calculator:'
  $until = (Get-Date).AddSeconds(12)
  while (-not $w -and (Get-Date) -lt $until) { Start-Sleep -Milliseconds 150; $w = Find-Calculator }
}
if (-not $w) { throw 'The calculator did not open' }
# a window that is not in front answers every press only after two seconds, and one that has just been restored is in front
$view = $w.GetCurrentPattern([System.Windows.Automation.WindowPattern]::Pattern)
$view.SetWindowVisualState('Minimized'); Start-Sleep -Milliseconds 250
$view.SetWindowVisualState('Normal'); Start-Sleep -Milliseconds 350
foreach ($id in 'clearButton','${ids.join("','")}') {
  $b = Find-Button $w $id
  if ($b) { $b.GetCurrentPattern([System.Windows.Automation.InvokePattern]::Pattern).Invoke() }
  elseif ($id -ne 'clearButton') { throw "No button $id" }
}
Start-Sleep -Milliseconds 100
(Find-Button $w 'CalculatorResults').Current.Name
`
}
