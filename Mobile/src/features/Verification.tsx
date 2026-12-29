import { useState } from 'react';
import { Platform, Text, View } from 'react-native';
import * as Picker from 'expo-image-picker';
import { api, Review } from '../api/client';
import { Btn, Card, Consent, Input, s } from '../components/ui';

type Asset = Picker.ImagePickerAsset;
async function attach(body: FormData, key: string, asset: Asset) {
  const name = asset.fileName || key + '.jpg';
  if (Platform.OS === 'web')
    body.append(key, asset.file || (await (await fetch(asset.uri)).blob()), name);
  else
    body.append(key, {
      uri: asset.uri,
      name,
      type: asset.mimeType || 'image/jpeg',
    } as unknown as Blob);
}

export default function Verification({
  review,
  reload,
  run,
}: {
  review: Review;
  reload: () => Promise<void>;
  run: (job: () => Promise<void>) => Promise<void> | void;
}) {
  const [method, choose] = useState('help');
  const [idType, setType] = useState('Passport');
  const [ref, setRef] = useState('');
  const [front, setFront] = useState<Asset>();
  const [selfie, setSelfie] = useState<Asset>();
  const [consent, setConsent] = useState(false);
  const [older, setOlder] = useState(false);
  const editable =
    ['Pending', 'Rejected'].includes(review.status) || review.stage === 'Information requested';
  async function pick(camera: boolean) {
    if (camera && Platform.OS !== 'web' && !(await Picker.requestCameraPermissionsAsync()).granted)
      throw Error('Camera access is off. You can request a private review instead.');
    const result =
      camera && Platform.OS !== 'web'
        ? await Picker.launchCameraAsync({
            cameraType: Picker.CameraType.front,
            mediaTypes: ['images'],
            quality: 0.75,
          })
        : await Picker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.8 });
    if (!result.canceled) (camera ? setSelfie : setFront)(result.assets[0]);
  }
  async function submit() {
    if (method === 'help') await api('/verification/assistance', { consent });
    else {
      if (!front || !selfie || ref.trim().length < 4)
        throw Error('Add the document reference, ID image and a current photo.');
      const form = new FormData();
      form.append('documentType', idType);
      form.append('documentReference', ref.trim());
      form.append('olderPhoto', String(older));
      form.append('consent', String(consent));
      await attach(form, 'idFront', front);
      await attach(form, 'liveSelfie', selfie);
      await api('/verification/submit', form);
    }
    setFront(undefined);
    setSelfie(undefined);
    setRef('');
    setConsent(false);
    await reload();
  }
  return (
    <>
      <Text style={s.title}>Identity review</Text>
      <Card>
        <Text style={s.label}>{review.review_method || 'RESIDENT'} · STATUS</Text>
        <Text style={s.name}>{review.stage || review.status}</Text>
        {review.id && (
          <Text selectable style={s.text}>
            Case {review.id}
          </Text>
        )}
        {review.review_notes && <Text style={s.text}>{review.review_notes}</Text>}
        <Text style={s.text}>
          {editable
            ? 'An old Aadhaar photo is okay. Use another current ID or ask for help. Do not upload Aadhaar or enter its number.'
            : review.status === 'Verified'
              ? 'You can now request a room.'
              : 'You can keep browsing while your case is reviewed. Check back here for updates.'}
        </Text>
        <Btn title="Refresh status" light onPress={() => run(reload)} />
      </Card>
      {editable && (
        <Card>
          <Text style={s.name}>Choose a review method</Text>
          <View style={s.row}>
            {['help', 'upload'].map((m) => (
              <Btn
                key={m}
                title={m === 'help' ? 'Private review' : 'Current ID'}
                light={method !== m}
                onPress={() => {
                  choose(m);
                  setConsent(false);
                }}
              />
            ))}
          </View>
          {method === 'help' ? (
            <Text style={s.text}>
              A reviewer can contact you to arrange a private identity check. No files needed now.
            </Text>
          ) : (
            <>
              <Consent value={older} set={setOlder} text="My original ID photo is outdated" />
              <View style={s.row}>
                {['Passport', 'Driving Licence', 'Voter ID'].map((t) => (
                  <Btn key={t} title={t} light={idType !== t} onPress={() => setType(t)} />
                ))}
              </View>
              <Input label="Document reference" value={ref} onChangeText={setRef} maxLength={100} />
              <Btn
                light
                title={front ? 'ID selected · Replace' : 'Choose ID image'}
                onPress={() => run(() => pick(false))}
              />
              <Btn
                light
                title={
                  selfie
                    ? 'Photo selected · Replace'
                    : Platform.OS === 'web'
                      ? 'Choose current photo'
                      : 'Take selfie'
                }
                onPress={() => run(() => pick(true))}
              />
            </>
          )}
          <Consent
            value={consent}
            set={setConsent}
            text={
              method === 'help'
                ? 'I agree to be contacted for identity review.'
                : 'I agree to encrypted storage and manual review of these files.'
            }
          />
          <Btn
            disabled={!consent}
            title={method === 'help' ? 'Request assisted review' : 'Submit for review'}
            onPress={() => run(submit)}
          />
        </Card>
      )}
    </>
  );
}
