-- LiftIQ migration 02: one shared vocabulary for exercises.
-- Mirrors backend/app/schemas/vocab.py and src/types/vocab.ts. Keep all three in sync.
-- Rows are re-labelled, never deleted.

begin;

alter table public.exercises drop constraint if exists exercises_muscle_group_check;
alter table public.exercises drop constraint if exists exercises_equipment_check;
alter table public.exercises drop constraint if exists exercises_movement_type_check;

-- 1. The 62 presets from the original seed get exact values.
update public.exercises e
set muscle_group = v.muscle_group, equipment = v.equipment, movement_type = v.movement_type
from (values
    ('Barbell Incline Bench Press', 'chest', 'barbell', 'push'),
    ('Flat Barbell Bench Press', 'chest', 'barbell', 'push'),
    ('Decline Barbell Bench Press', 'chest', 'barbell', 'push'),
    ('Incline Dumbbell Press', 'chest', 'dumbbell', 'push'),
    ('Flat Dumbbell Press', 'chest', 'dumbbell', 'push'),
    ('Dumbbell Incline Flyes', 'chest', 'dumbbell', 'isolation'),
    ('High-to-Low Cable Flyes', 'chest', 'cable', 'isolation'),
    ('Low-to-High Cable Flyes', 'chest', 'cable', 'isolation'),
    ('Chest Dips', 'chest', 'bodyweight', 'push'),
    ('Machine Chest Press', 'chest', 'machine', 'push'),
    ('Wide-Grip Lat Pulldown', 'back', 'cable', 'pull'),
    ('Neutral-Grip Lat Pulldown', 'back', 'cable', 'pull'),
    ('Pull-Ups', 'back', 'bodyweight', 'pull'),
    ('Chin-Ups', 'back', 'bodyweight', 'pull'),
    ('Single-Arm Cable Lat Pulldown', 'back', 'cable', 'pull'),
    ('Straight-Arm Cable Pulldown', 'back', 'cable', 'isolation'),
    ('Barbell Bent-Over Row', 'back', 'barbell', 'pull'),
    ('Chest-Supported T-Bar Row', 'back', 'machine', 'pull'),
    ('Seated Cable Row', 'back', 'cable', 'pull'),
    ('Single-Arm Dumbbell Row', 'back', 'dumbbell', 'pull'),
    ('Meadows Row', 'back', 'barbell', 'pull'),
    ('Face Pulls', 'shoulders', 'cable', 'pull'),
    ('Barbell Shrugs', 'back', 'barbell', 'isolation'),
    ('Barbell Back Squat', 'quads', 'barbell', 'squat'),
    ('Barbell Front Squat', 'quads', 'barbell', 'squat'),
    ('Hack Squat', 'quads', 'machine', 'squat'),
    ('Leg Press (45-degree)', 'quads', 'machine', 'squat'),
    ('Bulgarian Split Squat', 'quads', 'dumbbell', 'lunge'),
    ('Leg Extensions', 'quads', 'machine', 'isolation'),
    ('Walking Dumbbell Lunges', 'quads', 'dumbbell', 'lunge'),
    ('Barbell Romanian Deadlift (RDL)', 'hamstrings', 'barbell', 'hinge'),
    ('Conventional Barbell Deadlift', 'hamstrings', 'barbell', 'hinge'),
    ('Seated Leg Curl', 'hamstrings', 'machine', 'isolation'),
    ('Lying Leg Curl', 'hamstrings', 'machine', 'isolation'),
    ('Barbell Hip Thrust', 'glutes', 'barbell', 'hinge'),
    ('Dumbbell Romanian Deadlift', 'hamstrings', 'dumbbell', 'hinge'),
    ('Overhead Barbell Press (OHP)', 'shoulders', 'barbell', 'push'),
    ('Seated Dumbbell Shoulder Press', 'shoulders', 'dumbbell', 'push'),
    ('Standing Dumbbell Lateral Raise', 'shoulders', 'dumbbell', 'isolation'),
    ('Cable Lateral Raise', 'shoulders', 'cable', 'isolation'),
    ('Reverse Pec Deck Flyes', 'shoulders', 'machine', 'isolation'),
    ('Dumbbell Rear Delt Flyes', 'shoulders', 'dumbbell', 'isolation'),
    ('Cable Upright Row', 'shoulders', 'cable', 'pull'),
    ('Close-Grip Barbell Bench Press', 'triceps', 'barbell', 'push'),
    ('Cable Triceps Rope Pushdown', 'triceps', 'cable', 'isolation'),
    ('Barbell Skull Crushers', 'triceps', 'barbell', 'isolation'),
    ('Overhead Cable Triceps Extension', 'triceps', 'cable', 'isolation'),
    ('Weighted Tricep Dips', 'triceps', 'bodyweight', 'push'),
    ('Dumbbell Overhead Extension', 'triceps', 'dumbbell', 'isolation'),
    ('Standing Barbell Bicep Curl', 'biceps', 'barbell', 'isolation'),
    ('Incline Dumbbell Curl', 'biceps', 'dumbbell', 'isolation'),
    ('Preacher Curl (EZ-Bar)', 'biceps', 'barbell', 'isolation'),
    ('Hammer Curls (Dumbbell)', 'biceps', 'dumbbell', 'isolation'),
    ('Cable Bicep Curl', 'biceps', 'cable', 'isolation'),
    ('Concentration Curl', 'biceps', 'dumbbell', 'isolation'),
    ('Hanging Leg Raise', 'core', 'bodyweight', 'core'),
    ('Cable Kneeling Crunch', 'core', 'cable', 'core'),
    ('Ab Wheel Rollout', 'core', 'bodyweight', 'core'),
    ('Plank', 'core', 'bodyweight', 'core'),
    ('Russian Twists', 'core', 'bodyweight', 'core'),
    ('Standing Calf Raise', 'calves', 'machine', 'isolation'),
    ('Seated Calf Raise', 'calves', 'machine', 'isolation')
) as v(name, muscle_group, equipment, movement_type)
where e.user_id is null and lower(e.name) = lower(v.name);

-- 2. Anything else (custom exercises, hand-added presets) is mapped by its old label.
update public.exercises
set muscle_group = case
    when lower(trim(muscle_group)) in ('chest', 'back', 'shoulders', 'biceps', 'triceps', 'forearms', 'quads', 'hamstrings', 'glutes', 'calves', 'core', 'full_body') then lower(trim(muscle_group))
    when lower(trim(muscle_group)) in ('legs', 'quadriceps') then
      case
        when concat_ws(' ', name, target_muscle) ~* 'hamstring|leg curl|romanian|deadlift' then 'hamstrings'
        when concat_ws(' ', name, target_muscle) ~* 'glute|hip thrust' then 'glutes'
        when concat_ws(' ', name, target_muscle) ~* 'calf|calves|soleus' then 'calves'
        else 'quads'
      end
    when lower(trim(muscle_group)) = 'arms' then
      case
        when concat_ws(' ', name, target_muscle) ~* 'tricep|pushdown|skull' then 'triceps'
        when concat_ws(' ', name, target_muscle) ~* 'forearm|wrist|grip' then 'forearms'
        else 'biceps'
      end
    when lower(trim(muscle_group)) in ('abs', 'abdominals') then 'core'
    when lower(trim(muscle_group)) in ('delts', 'shoulder') then 'shoulders'
    when lower(trim(muscle_group)) = 'lats' then 'back'
    else 'full_body'
  end
where muscle_group not in ('chest', 'back', 'shoulders', 'biceps', 'triceps', 'forearms', 'quads', 'hamstrings', 'glutes', 'calves', 'core', 'full_body');

update public.exercises
set equipment = case
    when lower(trim(equipment)) in ('barbell', 'dumbbell', 'machine', 'cable', 'bodyweight', 'kettlebell', 'band', 'other') then lower(trim(equipment))
    when lower(trim(equipment)) in ('dumbbells', 'db') then 'dumbbell'
    when lower(trim(equipment)) in ('machines', 'smith machine') then 'machine'
    when lower(trim(equipment)) in ('cables') then 'cable'
    when lower(trim(equipment)) in ('kettlebells') then 'kettlebell'
    when lower(trim(equipment)) in ('bands', 'resistance band') then 'band'
    when lower(trim(equipment)) in ('none', 'body weight') then 'bodyweight'
    else 'other'
  end
where equipment not in ('barbell', 'dumbbell', 'machine', 'cable', 'bodyweight', 'kettlebell', 'band', 'other');

update public.exercises
set movement_type = case
    when lower(trim(movement_type)) in ('push', 'pull', 'squat', 'hinge', 'lunge', 'isolation', 'core', 'carry') then lower(trim(movement_type))
    when lower(trim(movement_type)) <> 'compound' then 'isolation'
    when muscle_group in ('chest', 'shoulders', 'triceps', 'full_body') then 'push'
    when muscle_group in ('back', 'biceps', 'forearms') then 'pull'
    when muscle_group = 'quads' then 'squat'
    when muscle_group in ('hamstrings', 'glutes') then 'hinge'
    when muscle_group = 'core' then 'core'
    else 'isolation'
  end
where movement_type not in ('push', 'pull', 'squat', 'hinge', 'lunge', 'isolation', 'core', 'carry');

-- 3. Enforce the vocabulary from now on. 'compound' is no longer a valid default.
alter table public.exercises alter column movement_type drop default;
alter table public.exercises add constraint exercises_muscle_group_check
  check (muscle_group in ('chest', 'back', 'shoulders', 'biceps', 'triceps', 'forearms', 'quads', 'hamstrings', 'glutes', 'calves', 'core', 'full_body'));
alter table public.exercises add constraint exercises_equipment_check
  check (equipment in ('barbell', 'dumbbell', 'machine', 'cable', 'bodyweight', 'kettlebell', 'band', 'other'));
alter table public.exercises add constraint exercises_movement_type_check
  check (movement_type in ('push', 'pull', 'squat', 'hinge', 'lunge', 'isolation', 'core', 'carry'));

commit;
