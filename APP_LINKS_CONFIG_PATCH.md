# Merge these fields into the existing `app.json`

Do not replace your existing `app.json`; it contains your current Expo, Firebase, maps, TURN, splash, and plugin configuration. Keep all of that unchanged.

Inside `expo.ios`, add:

```json
"associatedDomains": ["applinks:blooddonation.pk"]
```

Inside `expo.android`, add:

```json
"intentFilters": [
  {
    "action": "VIEW",
    "autoVerify": true,
    "data": [
      {
        "scheme": "https",
        "host": "blooddonation.pk",
        "pathPrefix": "/requests/"
      }
    ],
    "category": ["BROWSABLE", "DEFAULT"]
  }
]
```

If either property already exists in your real `app.json`, merge the entries rather than creating a duplicate property. The current `scheme`, Android package, and iOS bundle identifier remain unchanged.
