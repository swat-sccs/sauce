import * as jf from 'joiful';

import { HttpException } from '../error/httpException';
import * as taskFunctionMap from '../functions/taskFunctionMap';
import { StaffMessageModel, Task, TaskModel } from '../integration/models';
import { logger } from '../util/logging';
import { uuidv4 } from '../util/uuid';

/**
 */
export class AdminSearchReq {
  @jf
    .array({ elementClass: String })
    .single()
    .items((joi) => joi.valid('pending', 'executed', 'rejected', 'failed'))
    .default('pending')
  status: string[];

  @jf.any().optional()
  '_': any;
}

/**
 */
export class AdminModifyTaskReq {
  @jf.string().guid({ version: 'uuidv4' }).required()
  id: string;

  @jf.boolean().default(false)
  reject: boolean; // if true, reject, otherwise, execute

  /**
   * Query for the originating admin page. Used to preserve e.g. search
   * parameters when redirecting.
   */
  @jf.string().default('')
  query: string;
}

export const getTask = async (task: string): Promise<Task | null> => {
  return await TaskModel.findById(task).exec();
};

export const searchTasks = async (query: AdminSearchReq): Promise<Task[]> => {
  const results = await TaskModel.find().in('status', query.status).exec();
  logger.debug(`Returning ${results.length} results`);
  return results;
};

type TaskResult = 'failed' | 'rejected' | 'executed';

// Tasks run one at a time. Approvals can arrive together from the website and Discord, and running
// them in parallel could execute a task twice or give two new accounts the same UID.
let lastTask: Promise<unknown> = Promise.resolve();

export const modifyTask = (req: AdminModifyTaskReq): Promise<TaskResult> => {
  const result = lastTask.then(() => runTask(req));
  lastTask = result.catch(() => undefined);
  return result;
};

const runTask = async (req: AdminModifyTaskReq): Promise<TaskResult> => {
  logger.debug(`${req.reject ? 'Rejecting' : 'Accepting'} task ${req.id}`);

  const task = await TaskModel.findById(req.id).exec();

  if (!task) {
    logger.warn(`Task ${req.id} not found`);
    throw new HttpException(400, { message: `Task ${req.id} not found` });
  }

  if (task.status === 'executed' || task.status === 'rejected') {
    logger.warn(`Task ${req.id} is ${task.status} and cannot be modified`);
    throw new HttpException(400, {
      message: `Task ${req.id} is ${task.status} and cannot be modified`,
    });
  }

  if (req.reject) {
    logger.info(`Rejecting ${task.operation} task ${req.id}`);
    task.status = 'rejected';
    task.actionTimestamp = new Date();
    await task.save();

    return 'rejected';
  } else {
    logger.debug(`Executing ${task.operation} task ${req.id}`);
    try {
      await taskFunctionMap.functions[task.operation](task.data);
    } catch (err) {
      logger.error(`Execution of ${task.operation} task ${req.id} failed`, err);
      task.actionTimestamp = new Date();
      task.data['error'] = err.toString();
      task.markModified('data');
      task.status = 'failed';
      await task.save();
      logger.debug('Saved failure record to database');

      return 'failed';
    }

    if (task.data.error) {
      // left over from an earlier failed attempt
      delete task.data.error;
      task.markModified('data');
    }
    task.actionTimestamp = new Date();
    task.status = 'executed';

    await task.save();
    logger.info(`Successfully executed ${task.operation} task ${req.id}`);

    return 'executed';
  }
};

/**
 */
export class NewStaffMessage {
  @jf.date().required()
  startDate: Date;

  @jf.date().required()
  endDate: Date;

  @jf.string().required()
  message: string;

  @jf.number().required()
  tzOffset: number;
}

export const getStaffMessages = async () => {
  return await StaffMessageModel.find().exec();
};

export const addStaffMessage = async (msg: NewStaffMessage) => {
  const uuid = uuidv4();
  logger.info(`Creating new staff message ${uuid}`);

  await new StaffMessageModel({
    _id: uuid,
    startDate: new Date(msg.startDate.getTime() + msg.tzOffset*60000),
    endDate: new Date(msg.endDate.getTime() + msg.tzOffset*60000),
    message: msg.message,
  }).save();
};

export const deleteStaffMessage = async (id: string) => {
  logger.info(`Deleting staff message ${id}`);
  await StaffMessageModel.findByIdAndDelete(id).exec();
};
