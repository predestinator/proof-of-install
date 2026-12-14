import React, { useEffect, useState } from "react";
import ForgeReconciler, { Button, Form, FormFooter, FormSection, Label, Lozenge, Stack, Text, Textfield, useForm } from "@forge/react";
import { invoke } from "@forge/bridge";

function Panel() {
  const [state, setState] = useState(null);
  const [error, setError] = useState(null);
  const { handleSubmit, register } = useForm();

  const load = () => invoke("state").then(setState);
  useEffect(() => { load(); }, []);

  const save = async (data) => {
    const res = await invoke("register", data);
    setError(res.ok ? null : res.reason);
    if (res.ok) load();
  };

  if (!state) return <Text>Loading</Text>;

  if (state.boot) {
    const b = state.boot;
    return (
      <Stack space="space.100">
        <Lozenge appearance="success">Device confirmed install</Lozenge>
        <Text>Device {b.deviceId} booted on site {new Date(b.bootedAt * 1000).toLocaleString()}.</Text>
        <Text>Firmware {b.firmware}, load {b.currentMa} mA.</Text>
      </Stack>
    );
  }

  if (state.deviceId) {
    return (
      <Stack space="space.100">
        <Lozenge appearance="inprogress">Waiting for first boot</Lozenge>
        <Text>Device {state.deviceId} is linked to this job. The ticket updates when it powers up at the customer's place.</Text>
      </Stack>
    );
  }

  return (
    <Form onSubmit={handleSubmit(save)}>
      <FormSection>
        <Text>Link the device the installer is carrying. Its ID and public key are on the sticker or the first-flash log.</Text>
        <Label labelFor="deviceId">Device ID</Label>
        <Textfield id="deviceId" {...register("deviceId", { required: true })} />
        <Label labelFor="publicKey">Public key (64 hex characters)</Label>
        <Textfield id="publicKey" {...register("publicKey", { required: true })} />
        {error && <Text>{error}</Text>}
      </FormSection>
      <FormFooter>
        <Button appearance="primary" type="submit">Link device</Button>
      </FormFooter>
    </Form>
  );
}

ForgeReconciler.render(<React.StrictMode><Panel /></React.StrictMode>);
