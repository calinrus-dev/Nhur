-- Shape checks shared by the community operations. They mirror the TypeScript
-- contract. Rejections use 22023, which the client treats as final.
begin;

create function nhur_private.require_valid(accepted boolean, message text)
returns void language plpgsql immutable set search_path='' as $$
begin
  if accepted is not true then raise exception '%', message using errcode='22023'; end if;
end $$;
create function nhur_private.require_allowed(accepted boolean, message text)
returns void language plpgsql immutable set search_path='' as $$
begin
  if accepted is not true then raise exception '%', message using errcode='42501'; end if;
end $$;
create function nhur_private.require_fields(value jsonb, fields text[])
returns void language plpgsql immutable set search_path='' as $$
begin
  if jsonb_typeof(value) is distinct from 'object' then
    raise exception 'Invalid fields' using errcode='22023';
  end if;
  if value - fields <> '{}'::jsonb then raise exception 'Invalid fields' using errcode='22023'; end if;
end $$;

-- Identifiers of rows created by a client. Seeded catalogs use short slugs.
create function nhur_private.key_value(value jsonb)
returns text language plpgsql immutable set search_path='' as $$
declare result text := nhur_private.text_value(value,1,128);
begin
  perform nhur_private.require_valid(result ~ '^[A-Za-z0-9:._-]+$','Invalid identifier');
  return result;
end $$;
create function nhur_private.uuid_value(value jsonb)
returns uuid language plpgsql immutable set search_path='' as $$
declare result text := nhur_private.text_value(value,36,36);
begin
  perform nhur_private.require_valid(result ~* '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$','Invalid identifier');
  return result::uuid;
end $$;
create function nhur_private.integer_value(value jsonb, minimum integer, maximum integer)
returns integer language plpgsql immutable set search_path='' as $$
declare result numeric;
begin
  perform nhur_private.require_valid(jsonb_typeof(value)='number','Expected a number');
  result := (value#>>'{}')::numeric;
  perform nhur_private.require_valid(result=trunc(result) and result between minimum and maximum,'Number out of range');
  return result::integer;
end $$;
create function nhur_private.flag_value(value jsonb)
returns boolean language plpgsql immutable set search_path='' as $$
begin
  perform nhur_private.require_valid(jsonb_typeof(value)='boolean','Expected a flag');
  return (value#>>'{}')::boolean;
end $$;
create function nhur_private.option_value(value jsonb, options text[])
returns text language plpgsql immutable set search_path='' as $$
begin
  perform nhur_private.require_valid(jsonb_typeof(value)='string' and value#>>'{}' = any(options),'Unknown option');
  return value#>>'{}';
end $$;
create function nhur_private.accent_value(value jsonb)
returns text language sql immutable set search_path='' as $$
  select nhur_private.option_value(value,array['cyan','violet','rose','amber','mint','blue','coral','lime','stone']);
$$;
create function nhur_private.hex_value(value jsonb)
returns text language plpgsql immutable set search_path='' as $$
begin
  perform nhur_private.require_valid(jsonb_typeof(value)='string' and value#>>'{}' ~* '^#[0-9a-f]{6}$','Invalid color');
  return value#>>'{}';
end $$;
-- `local:` pictures exist on one device only, so they never reach other people.
create function nhur_private.picture_value(value jsonb)
returns text language plpgsql immutable set search_path='' as $$
declare result text := value#>>'{}';
begin
  if coalesce(jsonb_typeof(value),'null')='null' then return null; end if;
  perform nhur_private.require_valid(jsonb_typeof(value)='string' and length(result)<=500 and
    result ~* '^(asset:[a-z0-9-]+|media:[a-f0-9-]{36}|https://\S+)$','Invalid picture');
  return result;
end $$;
create function nhur_private.list_value(value jsonb, maximum integer)
returns jsonb language plpgsql immutable set search_path='' as $$
begin
  perform nhur_private.require_valid(jsonb_typeof(value)='array','Expected a list');
  perform nhur_private.require_valid(jsonb_array_length(value)<=maximum,'List too long');
  return value;
end $$;
create function nhur_private.text_list(value jsonb, maximum integer, item_length integer)
returns jsonb language plpgsql immutable set search_path='' as $$
begin
  perform nhur_private.list_value(value,maximum);
  perform nhur_private.catalog_text(item,1,item_length) from jsonb_array_elements(value) item;
  return value;
end $$;
create function nhur_private.picture_list(value jsonb, maximum integer)
returns jsonb language plpgsql immutable set search_path='' as $$
begin
  perform nhur_private.list_value(value,maximum);
  perform nhur_private.require_valid(nhur_private.picture_value(item) is not null,'Invalid picture')
    from jsonb_array_elements(value) item;
  return value;
end $$;
create function nhur_private.entry_id_list(value jsonb, maximum integer)
returns jsonb language plpgsql immutable set search_path='' as $$
begin
  perform nhur_private.list_value(value,maximum);
  perform nhur_private.uuid_value(item) from jsonb_array_elements(value) item;
  return value;
end $$;
create function nhur_private.link_value(value jsonb)
returns text language plpgsql immutable set search_path='' as $$
declare result text := nhur_private.text_value(value,1,2048);
begin
  perform nhur_private.require_valid(result ~* '^https?://[^\s/@]+(/\S*|\?\S*|#\S*)?$','Invalid link');
  return result;
end $$;
create function nhur_private.link_list(value jsonb, maximum integer)
returns jsonb language plpgsql immutable set search_path='' as $$
declare item jsonb;
begin
  perform nhur_private.list_value(value,maximum);
  for item in select * from jsonb_array_elements(value) loop
    perform nhur_private.require_fields(item,array['label','url','icon']);
    perform nhur_private.catalog_text(item->'label',1,80);
    perform nhur_private.link_value(item->'url');
    if item ? 'icon' then perform nhur_private.catalog_text(item->'icon',0,40); end if;
  end loop;
  return value;
end $$;

create function nhur_private.theme_value(value jsonb)
returns jsonb language plpgsql immutable set search_path='' as $$
declare field record;
begin
  perform nhur_private.require_fields(value,array['accent','accentAlt','canvas','backdrop','backdropImage','backdropDim',
    'backdropBlur','glass','glow','corners','font','bubble','bubbleFill']);
  for field in select key, content from jsonb_each(value) item(key,content) loop
    case
    when field.key in ('accent','accentAlt','canvas') then perform nhur_private.hex_value(field.content);
    when field.key='backdropImage' then perform nhur_private.picture_value(field.content);
    when field.key in ('backdropDim','backdropBlur','glow') then
      perform nhur_private.require_valid(jsonb_typeof(field.content)='number','Invalid theme');
      perform nhur_private.require_valid((field.content#>>'{}')::numeric between 0 and
        case when field.key='backdropBlur' then 40 else 1 end,'Invalid theme');
    else
      perform nhur_private.option_value(field.content, case field.key
        when 'backdrop' then array['aurora','nebula','stars','rain','embers','petals','snow','grid','waves','plain']
        when 'glass' then array['none','subtle','medium','heavy']
        when 'corners' then array['sharp','soft','round']
        when 'font' then array['outfit','grotesk','serif','fantasy','pixel','hand','mono','system']
        when 'bubble' then array['soft','tail','pill','square','cut']
        else array['gradient','glass','solid','outline','neon'] end);
    end case;
  end loop;
  return value;
end $$;

create function nhur_private.mask_sections(value jsonb)
returns jsonb language plpgsql immutable set search_path='' as $$
declare item jsonb; line jsonb;
begin
  perform nhur_private.list_value(value,24);
  perform nhur_private.require_valid(length(value::text)<=40000,'Sheet too long');
  for item in select * from jsonb_array_elements(value) loop
    perform nhur_private.require_fields(item,array['id','kind','title','text','fields','stats','tags','images']);
    perform nhur_private.key_value(item->'id');
    perform nhur_private.option_value(item->'kind',array['text','fields','stats','tags','gallery']);
    perform nhur_private.catalog_text(item->'title',0,80);
    if item ? 'text' then perform nhur_private.catalog_text(item->'text',0,8000); end if;
    if item ? 'tags' then perform nhur_private.text_list(item->'tags',40,60); end if;
    if item ? 'images' then perform nhur_private.picture_list(item->'images',24); end if;
    if item ? 'fields' then
      for line in select * from jsonb_array_elements(nhur_private.list_value(item->'fields',40)) loop
        perform nhur_private.require_fields(line,array['label','value']);
        perform nhur_private.catalog_text(line->'label',0,80);
        perform nhur_private.catalog_text(line->'value',0,500);
      end loop;
    end if;
    if item ? 'stats' then
      for line in select * from jsonb_array_elements(nhur_private.list_value(item->'stats',40)) loop
        perform nhur_private.require_fields(line,array['label','value','max']);
        perform nhur_private.catalog_text(line->'label',0,80);
        perform nhur_private.require_valid(jsonb_typeof(line->'value')='number' and jsonb_typeof(line->'max')='number',
          'Expected a number');
        perform nhur_private.require_valid(abs((line->>'value')::numeric)<=1000000 and
          (line->>'max')::numeric between 0 and 1000000,'Number out of range');
      end loop;
    end if;
  end loop;
  return value;
end $$;

create function nhur_private.home_sections(value jsonb)
returns jsonb language plpgsql immutable set search_path='' as $$
declare item jsonb;
begin
  for item in select * from jsonb_array_elements(nhur_private.list_value(value,24)) loop
    perform nhur_private.require_fields(item,
      array['id','kind','title','text','image','images','entryIds','links','layout','hidden']);
    perform nhur_private.key_value(item->'id');
    perform nhur_private.option_value(item->'kind',array['announcement','featured','latest','channels','wiki','members',
      'checkin','links','text','gallery']);
    if item ? 'title' then perform nhur_private.catalog_text(item->'title',0,80); end if;
    if item ? 'text' then perform nhur_private.catalog_text(item->'text',0,4000); end if;
    if item ? 'image' then perform nhur_private.picture_value(item->'image'); end if;
    if item ? 'images' then perform nhur_private.picture_list(item->'images',24); end if;
    if item ? 'entryIds' then perform nhur_private.entry_id_list(item->'entryIds',24); end if;
    if item ? 'links' then perform nhur_private.link_list(item->'links',20); end if;
    if item ? 'layout' then
      perform nhur_private.option_value(item->'layout',array['carousel','grid','list','banner']);
    end if;
    if item ? 'hidden' then perform nhur_private.flag_value(item->'hidden'); end if;
  end loop;
  return value;
end $$;

create function nhur_private.presentation_patch(value jsonb)
returns jsonb language plpgsql immutable set search_path='' as $$
declare item jsonb;
begin
  -- Roles have their own operations and their own hierarchy checks.
  perform nhur_private.require_fields(value,array['catalog','featuredEntryIds','customColor','glow','icon','layout',
    'welcome','slowMode','requireReview','allowLinks','theme','tagline','cover','avatar','language','tags','home',
    'levels','maskTemplates']);
  perform nhur_private.require_valid(length(value::text)<=50000,'Presentation too long');
  if value ? 'catalog' then perform nhur_private.text_list(value->'catalog',20,40); end if;
  if value ? 'featuredEntryIds' then perform nhur_private.entry_id_list(value->'featuredEntryIds',50); end if;
  if value ? 'customColor' then perform nhur_private.hex_value(value->'customColor'); end if;
  if value ? 'glow' then perform nhur_private.flag_value(value->'glow'); end if;
  if value ? 'icon' then perform nhur_private.catalog_text(value->'icon',0,12); end if;
  if value ? 'layout' then perform nhur_private.option_value(value->'layout',array['list','cards']); end if;
  if value ? 'welcome' then perform nhur_private.catalog_text(value->'welcome',0,240); end if;
  if value ? 'slowMode' then
    perform nhur_private.require_valid(nhur_private.integer_value(value->'slowMode',0,60) in (0,5,15,30,60),'Invalid slow mode');
  end if;
  if value ? 'requireReview' then perform nhur_private.flag_value(value->'requireReview'); end if;
  if value ? 'allowLinks' then perform nhur_private.flag_value(value->'allowLinks'); end if;
  if value ? 'theme' then perform nhur_private.theme_value(value->'theme'); end if;
  if value ? 'tagline' then perform nhur_private.catalog_text(value->'tagline',0,160); end if;
  if value ? 'cover' then perform nhur_private.picture_value(value->'cover'); end if;
  if value ? 'avatar' then perform nhur_private.picture_value(value->'avatar'); end if;
  if value ? 'language' then perform nhur_private.catalog_text(value->'language',0,40); end if;
  if value ? 'tags' then perform nhur_private.text_list(value->'tags',12,40); end if;
  if value ? 'home' then perform nhur_private.home_sections(value->'home'); end if;
  if value ? 'levels' then
    perform nhur_private.require_fields(value->'levels',array['enabled','names']);
    perform nhur_private.flag_value(value->'levels'->'enabled');
    for item in select * from jsonb_array_elements(nhur_private.list_value(value->'levels'->'names',20)) loop
      perform nhur_private.catalog_text(item,0,40);
    end loop;
  end if;
  if value ? 'maskTemplates' then
    for item in select * from jsonb_array_elements(nhur_private.list_value(value->'maskTemplates',12)) loop
      perform nhur_private.require_fields(item,array['id','name','description','sections']);
      perform nhur_private.key_value(item->'id');
      perform nhur_private.catalog_text(item->'name',1,60);
      perform nhur_private.catalog_text(item->'description',0,500);
      perform nhur_private.mask_sections(item->'sections');
    end loop;
  end if;
  return value;
end $$;

-- Blocks of an Entry or a wiki page. Plain paragraphs have no document header.
create function nhur_private.document_blocks(body text)
returns jsonb language plpgsql immutable set search_path='' as $$
declare blocks jsonb;
begin
  if body not like '[nhur:document:v1]%' then return null; end if;
  blocks := substr(body,length('[nhur:document:v1]')+1)::jsonb;
  return case when jsonb_typeof(blocks)='array' then blocks else '[]'::jsonb end;
exception when invalid_text_representation then return '[]'::jsonb;
end $$;
-- Pictures that only exist on the device of the author would be broken for everybody else.
create function nhur_private.entry_body(value jsonb)
returns text language plpgsql immutable set search_path='' as $$
declare result text := nhur_private.text_value(value,1,12000);
begin
  perform nhur_private.require_valid(not coalesce(jsonb_path_exists(nhur_private.document_blocks(result),
    '$.**?(exists(@.localMediaId) || (@.type()=="string" && @ like_regex "^local:[a-f0-9-]{36}$"))'),false),'Picture not uploaded');
  return result;
end $$;
commit;
