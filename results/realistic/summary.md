# Realistic pincer model

TetR/aTc promoter, shared ClpX with background B=50, k_prod=100, delta=0.01, u_max=1.0, P*=80.

| target          | tag          |   Vmax_tag |   Vmax_req | tag_limited   | promoter_limited   |   max_u |   min_u |   max_fall | feasible   |
|:----------------|:-------------|-----------:|-----------:|:--------------|:-------------------|--------:|--------:|-----------:|:-----------|
| step            | no_tag       |          0 |      0     | False         | False              |   0.064 |   0.001 |     -0     | True       |
| step            | AANDENYALAA  |        100 |      0     | False         | False              |   0.356 |   0.002 |     -0     | True       |
| step            | intermediate |        150 |      0     | False         | False              |   0.579 |   0.003 |     -0     | True       |
| step            | LAA-LAA      |        200 |      0     | False         | False              |   0.85  |   0.004 |     -0     | True       |
| step            | strong       |        300 |      0     | False         | True               |   1.271 |   0.006 |     -0     | False      |
| slow_pulse      | no_tag       |          0 |     43.5   | True          | False              |   0.064 |  -0.056 |      6     | False      |
| slow_pulse      | AANDENYALAA  |        100 |     43.5   | False         | False              |   0.356 |   0     |      6     | True       |
| slow_pulse      | intermediate |        150 |     37.7   | False         | False              |   0.579 |   0     |      6     | True       |
| slow_pulse      | LAA-LAA      |        200 |     31.9   | False         | False              |   0.85  |   0     |      6     | True       |
| slow_pulse      | strong       |        300 |     31.9   | False         | True               |   1.271 |   0     |      6     | False      |
| medium_pulse    | no_tag       |          0 |     73.5   | True          | False              |   0.104 |  -0.096 |     10     | False      |
| medium_pulse    | AANDENYALAA  |        100 |     73.5   | False         | False              |   0.37  |   0     |     10     | True       |
| medium_pulse    | intermediate |        150 |     63.7   | False         | False              |   0.58  |   0     |     10     | True       |
| medium_pulse    | LAA-LAA      |        200 |     53.9   | False         | False              |   0.85  |   0     |     10     | True       |
| medium_pulse    | strong       |        300 |     53.9   | False         | True               |   1.271 |   0     |     10     | False      |
| fast_pulse      | no_tag       |          0 |    298.5   | True          | False              |   0.404 |  -0.396 |     40     | False      |
| fast_pulse      | AANDENYALAA  |        100 |    298.5   | True          | False              |   0.631 |  -0.205 |     40     | False      |
| fast_pulse      | intermediate |        150 |    258.7   | True          | False              |   0.798 |  -0.099 |     40     | False      |
| fast_pulse      | LAA-LAA      |        200 |    218.9   | True          | True               |   1.016 |  -0.008 |     40     | False      |
| fast_pulse      | strong       |        300 |    218.9   | False         | True               |   1.366 |   0     |     40     | False      |
| very_fast_pulse | no_tag       |          0 |    598.5   | True          | False              |   0.804 |  -0.796 |     80     | False      |
| very_fast_pulse | AANDENYALAA  |        100 |    598.5   | True          | True               |   1.016 |  -0.589 |     80     | False      |
| very_fast_pulse | intermediate |        150 |    518.7   | True          | True               |   1.177 |  -0.469 |     80     | False      |
| very_fast_pulse | LAA-LAA      |        200 |    438.9   | True          | True               |   1.38  |  -0.314 |     80     | False      |
| very_fast_pulse | strong       |        300 |    438.9   | True          | True               |   1.692 |  -0.135 |     80     | False      |
| sine            | no_tag       |          0 |   2998.51  | True          | False              |   0.036 |  -0.028 |      3.142 | False      |
| sine            | AANDENYALAA  |        100 |   2998.51  | True          | False              |   0.36  |  -0.002 |      3.142 | False      |
| sine            | intermediate |        150 |   2598.71  | True          | False              |   0.582 |  -0.001 |      3.142 | False      |
| sine            | LAA-LAA      |        200 |   2198.91  | True          | False              |   0.852 |  -0.001 |      3.142 | False      |
| sine            | strong       |        300 |   2198.91  | True          | True               |   1.272 |  -0     |      3.142 | False      |
| ramp            | no_tag       |          0 |      0     | False         | False              |   0.02  |   0     |     -0     | True       |
| ramp            | AANDENYALAA  |        100 |      0     | False         | False              |   0.357 |   0     |     -0     | True       |
| ramp            | intermediate |        150 |      0     | False         | False              |   0.58  |   0     |     -0     | True       |
| ramp            | LAA-LAA      |        200 |      0     | False         | False              |   0.851 |   0     |     -0     | True       |
| ramp            | strong       |        300 |      0     | False         | True               |   1.272 |   0     |     -0     | False      |
| therapeutic     | no_tag       |          0 |     73.5   | True          | False              |   0.104 |  -0.096 |     10     | False      |
| therapeutic     | AANDENYALAA  |        100 |     73.5   | False         | False              |   0.37  |   0     |     10     | True       |
| therapeutic     | intermediate |        150 |     63.7   | False         | False              |   0.58  |   0     |     10     | True       |
| therapeutic     | LAA-LAA      |        200 |     53.9   | False         | False              |   0.85  |   0     |     10     | True       |
| therapeutic     | strong       |        300 |     53.9   | False         | True               |   1.271 |   0     |     10     | False      |
| two_phase       | no_tag       |          0 |     11.355 | True          | False              |   0.046 |  -0.034 |      4     | False      |
| two_phase       | AANDENYALAA  |        100 |     11.355 | False         | False              |   0.362 |   0.001 |      4     | True       |
| two_phase       | intermediate |        150 |     10.286 | False         | False              |   0.58  |   0.002 |      4     | True       |
| two_phase       | LAA-LAA      |        200 |      9.217 | False         | False              |   0.85  |   0.003 |      4     | True       |
| two_phase       | strong       |        300 |      9.217 | False         | True               |   1.271 |   0.004 |      4     | False      |
