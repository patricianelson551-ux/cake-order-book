#!/bin/bash
# Pulls real Gumroad numbers into dashboard/data.json
# usage: ./refresh-dashboard.sh /path/to/token-file
set -e
cd "$(dirname "$0")"
TOKEN=$(cat "$1")
curl -s "https://api.gumroad.com/v2/sales?access_token=$TOKEN" > /tmp/gm_sales.json
curl -s "https://api.gumroad.com/v2/products/pvgixp?access_token=$TOKEN" > /tmp/gm_prod.json
python3 - <<'PY'
import json, datetime, collections
sales = json.load(open('/tmp/gm_sales.json')).get('sales', [])
prod = json.load(open('/tmp/gm_prod.json')).get('product', {})
rows = []
for s in sales:
    if s.get('refunded'): continue
    rows.append({'created_at': s.get('created_at',''), 'price_cents': int(s.get('price_cents') or 0), 'product': s.get('product_name','')})
total_cents = sum(r['price_cents'] for r in rows)
by_day = collections.Counter()
rev_day = collections.Counter()
for r in rows:
    d = (r['created_at'] or '')[:10]
    if d:
        by_day[d] += 1
        rev_day[d] += r['price_cents']
today = datetime.date.today()
days = []
for i in range(13, -1, -1):
    d = (today - datetime.timedelta(days=i)).isoformat()
    days.append({'date': d, 'orders': by_day.get(d,0), 'revenue': round(rev_day.get(d,0)/100,2)})
out = {
  'updated_at': datetime.datetime.now(datetime.timezone.utc).isoformat(),
  'currency': '$',
  'product': {'name': prod.get('name','Cake Order Book - full version'),
              'price': '$9',
              'published': bool(prod.get('published')),
              'url': 'https://chipeur4.gumroad.com/l/cake-order-book'},
  'totals': {'orders': len(rows), 'revenue': round(total_cents/100,2)},
  'days': days,
  'sales': rows[-20:],
  'not_measured': ['Visitors to the app itself (no analytics account)', 'Free orders created inside the app', 'Time spent before someone buys'],
  'note': 'Money in is gross sales before Gumroad takes 10% + $0.50 per sale. Payout also needs the bank account connected in Gumroad.'
}
json.dump(out, open('dashboard/data.json','w'), indent=2)
print('orders', len(rows), 'revenue', round(total_cents/100,2), 'published', out['product']['published'])
PY
