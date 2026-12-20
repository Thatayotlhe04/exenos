"""Standalone BPC arithmetic worksheet. Run from repo root with python3 tests/worksheet.py.
Print the proposed answers for review. Never update the frozen file automatically.
Amounts in pula. Input prices transcribed separately from the 2025/2026 sheets.
"""
from decimal import Decimal as D, ROUND_HALF_UP
import json

# fixed, small first and next, medium, large and mining (energy, demand)
sheets = {
    '2026-07': ('131.16', ('1.4286', '2.2065'), ('1.2589', '353.1668'),
                ('1.1350', '332.4329'), ('1.2161', '356.1781')),
    '2026-08': ('142.96', ('1.5572', '2.4051'), ('1.3722', '384.9518'),
                ('1.2372', '362.3519'), ('1.3255', '388.2341')),
}
classes = ['small', 'medium', 'large', 'mining']
rows = []


def cents(pula):
    return int(pula.quantize(D('.01'), rounding=ROUND_HALF_UP) * 100)


def calculate(month, category, usage, peak, maximum, adjustment):
    # Continuation in January is strictly hypothetical.
    fixed, *pairs = sheets[min(month, '2026-08')]
    first, second = map(D, pairs[classes.index(category)])
    energy = usage * first
    demand = D(0)
    if category == 'small':
        if usage > 500:
            energy += (usage - 500) * (second - first)
    else:
        demand = max(peak, maximum * D('0.8')) * second
    amounts = [cents(x) for x in (energy, demand, usage / 10, D(fixed), adjustment)]
    rows.append([month, category, *map(str, (usage, peak, maximum, adjustment)),
                 *amounts[:4], sum(amounts)])


for period in ['2026-07', '2026-08', '2026-12', '2027-01']:
    for name in classes:
        calculate(period, name, D('102345.678'), D('319.123'), D('400.001'), D('-2.51'))
for q in ['0', '.049', '.050', '.051', '12.499', '12.500', '12.501', '499.999',
          '500', '500.001', '500.01', '501']:
    calculate('2026-12', 'small', D(q), D(0), D(0), D('0.01'))
for peak in ['319.999', '320', '320.001', '320.002']:
    calculate('2026-12', 'large', D('1234567.89'), D(peak), D('400'), D('521.43'))
print('[\n' + ',\n'.join('  ' + json.dumps(row) for row in rows) + '\n]')
