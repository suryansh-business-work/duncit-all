import { FormControl, FormControlLabel, FormLabel, Link, Radio, RadioGroup, Stack, Typography } from '@mui/material';
import { NEARBY_CENTRE_GROUP_KEY, nearbyCentreGroups, nearbyCentreSourceText, nearbyCentreText, strategicWebUrl } from '@duncit/utils';
import { useTranslation } from '../../i18n';
import type { NearbyCentre } from '../../types';

const LABEL_ID = 'nearby-centre-label';

function Address({ option }: Readonly<{ option: NearbyCentre }>) {
  const { t } = useTranslation();
  return (
    <Stack component="span">
      <Typography component="span" variant="body2" sx={{ fontWeight: 'fontWeightMedium' }}>
        {option.label || nearbyCentreText(t, option)}
      </Typography>
      <Typography component="span" variant="caption" sx={{ color: 'text.secondary' }}>
        {nearbyCentreSourceText(t, option)}
      </Typography>
      {option.label ? (
        <Typography component="span" variant="caption">
          {nearbyCentreText(t, option)}
        </Typography>
      ) : null}
      {option.precision === 'AREA' ? (
        <Typography component="span" variant="caption" sx={{ color: 'text.secondary' }}>
          {t('strategic.nearby.centre.approximate')}
        </Typography>
      ) : null}
    </Stack>
  );
}

interface Props {
  options: readonly NearbyCentre[];
  value: string;
  onChange: (key: string) => void;
}

/** Every address on record, under where it comes from. One choice in all: they are one radio group. */
export default function CentreChoice({ options, value, onChange }: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <FormControl>
      <FormLabel id={LABEL_ID}>{t('strategic.nearby.centre.pick')}</FormLabel>
      <RadioGroup aria-labelledby={LABEL_ID} name="centre_key" value={value} onChange={(_event, key) => onChange(key)}>
        {nearbyCentreGroups(options).map(({ group, options: listed }) => (
          <Stack key={group} data-testid={`nearby-centres-${group}`} sx={{ mt: 1 }}>
            <Typography variant="overline" component="p">
              {t(NEARBY_CENTRE_GROUP_KEY[group])}
            </Typography>
            {listed.map((option) => {
              const post = strategicWebUrl(option.source_url);
              return (
                <Stack key={option.key} direction="row" sx={{ alignItems: 'center', flexWrap: 'wrap', columnGap: 1 }}>
                  <FormControlLabel value={option.key} control={<Radio size="small" />} label={<Address option={option} />} data-testid={`nearby-centre-${option.key}`} />
                  {post ? (
                    <Link href={post} target="_blank" rel="noopener noreferrer" variant="caption">
                      {t('strategic.nearby.centre.openPost')}
                    </Link>
                  ) : null}
                </Stack>
              );
            })}
          </Stack>
        ))}
      </RadioGroup>
    </FormControl>
  );
}
