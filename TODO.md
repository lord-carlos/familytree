# Family Tree - TODO

## High Priority

- [x] **Make hidden nodes obvious to the user**
  When a node is clicked (for example a child/grandchild), branches such as grandparents can disappear. Right now the only indication is two tiny icons on cards. Add a clear, visible affordance (e.g. a "hidden relatives" badge / expand button with count, a tooltip/hint, or an animation) so it is obvious that family members are hidden and how to show them again.

- [x] **Fix layout for multiple spouses / divorced partners**
  When a person has two spouses (e.g. first and second wife), the spouses are currently grouped near each other and connected to each other instead of being placed left and right of the central person. Two spouses with children is the priority case; also decide on a sensible layout for 3+ spouses if needed.
  Concrete example from the local complex test tree: Alex Müller has spouses Maria Schneider and Sophie Wagner; Lena/Tom are Alex+Maria's children, while Mia/Noah are Alex+Sophie's children (the stored `parents` arrays are correct). The chart draws Alex, Maria, Sophie in a row and makes Mia/Noah look like they belong to Maria+Sophie instead of Alex+Sophie. Likely cause in `family-chart`: `setupSpouses()` places all of a person's spouses on one side based on gender, and child-link positioning then attaches children to the wrong pair. Fix likely needs a custom layout/patch around spouse placement and child links.

## Local test data

The local dev database (`data/family.db`, gitignored) contains a 4-generation test tree with 21 people, including multiple spouses/children and deep branches that trigger hidden-node behaviour. The original local tree is backed up at `data/family.backup.json`, and the seed tree is saved at `data/complex-test-tree.json`.
