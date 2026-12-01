const dotenv = require('dotenv');

dotenv.config();

function getIceServers() {
  const iceServers = [];

  // Parse STUN servers from env
  let stunList = ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'];
  if (process.env.STUN_SERVERS) {
    try {
      stunList = JSON.parse(process.env.STUN_SERVERS);
    } catch {
      stunList = [process.env.STUN_SERVERS];
    }
  }

  iceServers.push({
    urls: stunList
  });

  // Configurable TURN server
  if (process.env.TURN_SERVER_URL) {
    const turnConfig = {
      urls: process.env.TURN_SERVER_URL
    };
    if (process.env.TURN_SERVER_USERNAME) {
      turnConfig.username = process.env.TURN_SERVER_USERNAME;
    }
    if (process.env.TURN_SERVER_CREDENTIAL) {
      turnConfig.credential = process.env.TURN_SERVER_CREDENTIAL;
    }
    iceServers.push(turnConfig);
  }

  return iceServers;
}

module.exports = {
  getIceServers
};
