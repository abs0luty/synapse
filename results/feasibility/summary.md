# Waveform feasibility results

Parameters: beta=100, delta=0.01, Km=100, u_max=1.0, Pss=80.

## Feasible targets

| target          |   AANDENYALAA |   LAA-LAA |   intermediate |   no_tag |
|:----------------|--------------:|----------:|---------------:|---------:|
| fast_pulse      |             0 |         1 |              0 |        0 |
| medium_pulse    |             1 |         1 |              1 |        0 |
| ramp            |             1 |         1 |              1 |        1 |
| sine            |             1 |         1 |              1 |        0 |
| slow_pulse      |             1 |         1 |              1 |        0 |
| step            |             1 |         1 |              1 |        1 |
| therapeutic     |             1 |         1 |              1 |        0 |
| two_phase       |             1 |         1 |              1 |        0 |
| very_fast_pulse |             0 |         0 |              0 |        0 |

## RMSE with clipped input

| target          |   AANDENYALAA |   LAA-LAA |   intermediate |   no_tag |
|:----------------|--------------:|----------:|---------------:|---------:|
| fast_pulse      |          0.86 |      0.01 |           0.18 |    37.29 |
| medium_pulse    |          0.01 |      0.01 |           0.01 |    33.66 |
| ramp            |          0    |      0    |           0    |     0    |
| sine            |          0.01 |      0    |           0    |    29.55 |
| slow_pulse      |          0.01 |      0.01 |           0.01 |    29.29 |
| step            |          0.01 |      0.01 |           0.01 |     0.1  |
| therapeutic     |          0.03 |      0.02 |           0.02 |    34.14 |
| two_phase       |          0.01 |      0    |           0.01 |     9.76 |
| very_fast_pulse |          2.12 |      0.62 |           1.14 |    38.14 |

## Maximum required input

| target          |   AANDENYALAA |   LAA-LAA |   intermediate |   no_tag |
|:----------------|--------------:|----------:|---------------:|---------:|
| fast_pulse      |         0.452 |     0.897 |          0.675 |    0.064 |
| medium_pulse    |         0.452 |     0.897 |          0.675 |    0.064 |
| ramp            |         0.462 |     0.906 |          0.684 |    0.018 |
| sine            |         0.456 |     0.899 |          0.677 |    0.036 |
| slow_pulse      |         0.452 |     0.897 |          0.675 |    0.064 |
| step            |         0.452 |     0.897 |          0.675 |    0.064 |
| therapeutic     |         0.463 |     0.897 |          0.675 |    0.104 |
| two_phase       |         0.457 |     0.897 |          0.675 |    0.046 |
| very_fast_pulse |         0.452 |     0.897 |          0.675 |    0.064 |
