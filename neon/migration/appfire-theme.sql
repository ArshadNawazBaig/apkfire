-- After deploying the Appfire reader and applying neon/schema.sql, run this
-- file with the schema owner in the Neon SQL editor or psql. It is repeatable.
begin;

do $migration$
declare
  site record;
  theme jsonb;
  options jsonb;
  image_path text[];
  image_url text;
begin
  for site in
    select id, payload from public.studio_sites
    where jsonb_typeof(payload->'theme') = 'object' and payload->'theme' ? 'appyn'
    order by id for no key update
  loop
    theme := (site.payload->'theme') - 'appyn';
    options := public.studio_theme_options(site.payload);
    if theme->>'name' = 'Appyn' then
      theme := jsonb_set(theme, '{name}', '"Appfire"');
    end if;
    if options->'referenceCatalog' = 'true'::jsonb then
      if theme->>'heroTitle' = 'Theme Appyn for Android Apps' then
        theme := jsonb_set(theme, '{heroTitle}', '"Theme Appfire for Android Apps"');
      end if;
      if options->>'footerText' = '© Copyright 2025 - Appyn Theme' then
        options := jsonb_set(options, '{footerText}', '"© Copyright 2025 - Appfire Theme"');
      end if;
    end if;

    -- Only image fields that point to a known bundled asset change.
    for image_path in
      select array[key] from unnest(array['logo','footerLogo','favicon']) key
      union all select array['covers', (position - 1)::text]
        from generate_series(1, case when jsonb_typeof(options->'covers') = 'array'
          then jsonb_array_length(options->'covers') else 0 end) position
      union all select array['ads', slot, variant]
        from unnest(array['header','home','single','singleMiddle','sidebar','footer']) slot
        cross join unnest(array['desktop','mobile']) variant
    loop
      image_url := options#>>image_path;
      if image_url ~ '^/artwork/appyn-(catalog/[a-f0-9]{18}[.](png|jpg|webp)|(logo|icon|categories)[.]png|(demo|middle|post)-ad[.]webp)$' then
        options := jsonb_set(options, image_path, to_jsonb(replace(image_url, '/artwork/appyn-', '/artwork/appfire-')));
      end if;
    end loop;
    theme := jsonb_set(theme, '{appfire}', options);
    update public.studio_sites set payload = jsonb_set(payload, '{theme}', theme) where id = site.id;
  end loop;
end;
$migration$;
commit;
