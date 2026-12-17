-- Optional production demo only. Never run the old pre-auth seed here.
-- Replace the placeholder locally with the signed-in demo owner's email.
begin;
do $demo$
declare
  me uuid;
  marta uuid := 'b117e100-0000-4000-8000-000000000001';
  jordi uuid := 'b117e100-0000-4000-8000-000000000002';
  carme uuid := 'b117e100-0000-4000-8000-000000000003';
  luna uuid := 'b117e200-0000-4000-8000-000000000001';
  coco uuid := 'b117e200-0000-4000-8000-000000000002';
  pip uuid := 'b117e200-0000-4000-8000-000000000003';
  nala uuid := 'b117e200-0000-4000-8000-000000000004';
  bruno uuid := 'b117e200-0000-4000-8000-000000000005';
  upcoming uuid := gen_random_uuid();
  active uuid := gen_random_uuid();
  past uuid := gen_random_uuid();
  incoming uuid := gen_random_uuid();
  helping uuid := gen_random_uuid();
  t timestamptz := date_trunc('hour',now());
begin
  select id into strict me from auth.users where lower(email) = lower('DEMO_OWNER_EMAIL');
  if exists (select 1 from auth.users where id in (marta,jordi,carme)) then
    raise notice 'Demo IDs already exist; nothing added.';
    return;
  end if;

  -- Non-login fixtures for the profile FK. No password, OAuth identity or real address.
  -- The existing signup trigger creates their public profiles.
  insert into auth.users (id,email,raw_user_meta_data,banned_until) values
    (marta,'marta@veins.example.invalid','{"full_name":"Marta · Demo"}','2099-12-31'),
    (jordi,'jordi@veins.example.invalid','{"full_name":"Jordi · Demo"}','2099-12-31'),
    (carme,'carme@veins.example.invalid','{"full_name":"Carme · Demo"}','2099-12-31');
  update public.profiles set village_or_area='Gelida',latitude=41.440,longitude=1.863 where id=marta;
  update public.profiles set village_or_area='Sant Sadurní d’Anoia',latitude=41.425,longitude=1.785 where id=jordi;
  update public.profiles set village_or_area='Martorell',latitude=41.474,longitude=1.930 where id=carme;
  insert into public.connections(inviter_id,invitee_id,status,accepted_at) values
    (me,marta,'accepted',t),(jordi,me,'accepted',t),(me,carme,'accepted',t);
  insert into public.dogs(id,owner_id,name,species,care_details) values
    (luna,me,'Luna · Demo','Cat','Wet food at 6 pm. Keep the balcony closed.'),
    (coco,me,'Coco · Demo','Rabbit','Top up hay and water. Likes a quiet corner.'),
    (pip,me,'Pip · Demo','Bird','Fresh water and seed mix. Keep the cage closed.'),
    (nala,marta,'Nala · Demo','Cat','Refill the blue water bowl and check the litter tray.'),
    (bruno,jordi,'Bruno · Demo','Dog','A short walk on the lead after breakfast.');
  insert into public.requests(id,requester_id,sitter_id,"start","end",status,completed_at) values
    (upcoming,me,carme,t+interval '3 days',t+interval '3 days 3 hours','pending',null),
    (active,me,marta,t-interval '1 hour',t+interval '5 hours','accepted',null),
    (past,me,jordi,t-interval '4 days',t-interval '4 days'+interval '2 hours','done',t-interval '4 days'+interval '2 hours'),
    (incoming,marta,me,t+interval '2 days',t+interval '2 days 3 hours','pending',null),
    (helping,jordi,me,t-interval '2 hours',t+interval '4 hours','accepted',null);
  insert into public.request_dogs(request_id,dog_id,requester_id) values
    (upcoming,coco,me),(upcoming,pip,me),(active,luna,me),(past,pip,me),
    (incoming,nala,marta),(helping,bruno,jordi);
  insert into public.checkins(request_id,message,created_at) values
    (active,'Luna has eaten and is sleeping by the window.',t-interval '15 minutes'),
    (past,'Pip has fresh water and is singing again.',t-interval '4 days'+interval '1 hour');
  insert into public.ratings(request_id,stars,thanks) values (past,5,'Thank you for looking after Pip!');
end $demo$;
commit;
