import { serve } from './serve'
import { createVoice } from './voiceEngine'

// Runs as an Electron utility process, like the recogniser.
const voice = createVoice(process.argv[2]!)
serve(voice.say)
