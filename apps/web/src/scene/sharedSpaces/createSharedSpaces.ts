import { InteriorBuilder } from './InteriorBuilder'
import { addLounge } from './addLounge'
import { addMeetingRoom } from './addMeetingRoom'
import { addPantry } from './addPantry'
import { addWorkplace } from './addWorkplace'

export function createSharedSpaces() {
  const interior = new InteriorBuilder()
  interior.place([-2.5, 0, -2.33], addPantry)
  interior.place([3.73, 0, -2.27], addMeetingRoom)
  interior.place([-3.73, 0, 0.52], addLounge)
  addWorkplace(interior)
  return interior.build()
}
