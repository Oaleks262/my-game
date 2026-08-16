const secure=window.location.protocol==='https:';
const productionSocket=`${secure?'wss':'ws'}://${window.location.host}`;
const developmentSocket=`${secure?'wss':'ws'}://${window.location.hostname}:5000`;

export const WS_URL=import.meta.env.VITE_WS_URL||(import.meta.env.PROD?productionSocket:developmentSocket);
export const ICE_SERVERS=[
  {urls:'stun:stun.cloudflare.com:3478'},
  {urls:'stun:stun.l.google.com:19302'},
  ...(import.meta.env.VITE_TURN_URL?[{
    urls:import.meta.env.VITE_TURN_URL,
    username:import.meta.env.VITE_TURN_USERNAME,
    credential:import.meta.env.VITE_TURN_CREDENTIAL
  }]:[])
];
