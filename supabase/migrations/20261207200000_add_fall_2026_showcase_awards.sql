alter table sigaida.projects
  add column award_place smallint,
  add constraint projects_award_place_unique unique (award_place),
  add constraint projects_award_eligibility check (
    award_place is null or (
      published and lower(semester) = 'fall 2026' and award_place between 1 and 3
    )
  );
