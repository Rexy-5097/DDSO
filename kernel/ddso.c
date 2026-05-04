// SPDX-License-Identifier: GPL-2.0
#include <linux/blkdev.h>
#include <linux/jiffies.h>
#include <linux/kernel.h>
#include <linux/math64.h>
#include <linux/module.h>
#include <linux/rbtree.h>
#include <linux/slab.h>

#include "blk.h"
#include "blk-mq.h"
#include "blk-mq-sched.h"
#include "elevator.h"

#define CREATE_TRACE_POINTS
#include "ddso_trace.h"

#define DDSO_STARVATION_JIFFIES	((unsigned long)msecs_to_jiffies(100))
#define DDSO_SAMPLE_WINDOW	256U
#define DDSO_BATCH_THRESHOLD	64U
#define DDSO_BATCH_SIZE		16U
#define DDSO_STABLE_THRESHOLD	16U
#define DDSO_VARIANCE_HIGH	(1ULL << 17)
#define DDSO_VARIANCE_LOW	(1ULL << 13)

enum ddso_algo {
	DDSO_FIFO = 0,
	DDSO_SSTF = 1,
	DDSO_BATCH = 2,
};

struct ddso_data {
	spinlock_t lock;
	struct list_head fifo_list;
	struct list_head dispatch;
	struct rb_root sort_list;
	sector_t last_insert_pos;
	sector_t last_dispatch_pos;
	u64 seek_total;
	u64 seek_sq_total;
	u32 sample_count;
	u32 queued;
	u32 batching;
	u32 stable_counter;
	u8 current_algo;
	bool has_insert_pos;
	bool has_dispatch_pos;
	unsigned long last_switch_time;
};

static u64 ddso_abs_sector_diff(sector_t a, sector_t b)
{
	return (a >= b) ? (u64)(a - b) : (u64)(b - a);
}

static void ddso_account_seek_sample(struct ddso_data *dd, struct request *rq)
{
	u64 dist = 0;

	if (dd->sample_count >= DDSO_SAMPLE_WINDOW) {
		dd->seek_total >>= 1;
		dd->seek_sq_total >>= 1;
		dd->sample_count >>= 1;
	}

	if (dd->has_insert_pos)
		dist = ddso_abs_sector_diff(blk_rq_pos(rq), dd->last_insert_pos) >> 6;

	dd->seek_total += dist;
	dd->seek_sq_total += dist * dist;
	dd->sample_count++;
	dd->last_insert_pos = blk_rq_pos(rq);
	dd->has_insert_pos = true;
}

static u64 ddso_compute_variance(const struct ddso_data *dd)
{
	u64 mean;
	u64 mean_sq;
	u64 variance;

	if (!dd->sample_count)
		return 0;

	mean = dd->seek_total;
	do_div(mean, dd->sample_count);

	mean_sq = dd->seek_sq_total;
	do_div(mean_sq, dd->sample_count);

	variance = mean * mean;

	return (mean_sq > variance) ? (mean_sq - variance) : 0;
}

static void ddso_remove_request(struct ddso_data *dd, struct request *rq)
{
	list_del_init(&rq->queuelist);

	if (!RB_EMPTY_NODE(&rq->rb_node))
		elv_rb_del(&dd->sort_list, rq);
}

static struct request *ddso_from_pos(struct ddso_data *dd, sector_t pos)
{
	struct rb_node *node = dd->sort_list.rb_node;
	struct request *rq;
	struct request *best = NULL;

	while (node) {
		rq = rb_entry_rq(node);
		if (blk_rq_pos(rq) >= pos) {
			best = rq;
			node = node->rb_left;
		} else {
			node = node->rb_right;
		}
	}

	return best;
}

static struct request *ddso_sstf_request(struct ddso_data *dd)
{
	struct request *next;
	struct request *prev;
	struct rb_node *node;
	u64 next_dist;
	u64 prev_dist;

	if (RB_EMPTY_ROOT(&dd->sort_list))
		return NULL;

	if (!dd->has_dispatch_pos)
		return rb_entry_rq(rb_first(&dd->sort_list));

	next = ddso_from_pos(dd, dd->last_dispatch_pos);
	if (!next)
		return rb_entry_rq(rb_last(&dd->sort_list));

	node = rb_prev(&next->rb_node);
	if (!node)
		return next;

	prev = rb_entry_rq(node);
	next_dist = ddso_abs_sector_diff(blk_rq_pos(next), dd->last_dispatch_pos);
	prev_dist = ddso_abs_sector_diff(blk_rq_pos(prev), dd->last_dispatch_pos);

	return (prev_dist <= next_dist) ? prev : next;
}

static void ddso_fill_batch(struct ddso_data *dd)
{
	u32 count = 0;

	while (count < DDSO_BATCH_SIZE && !list_empty(&dd->fifo_list)) {
		struct request *rq;

		rq = rq_entry_fifo(dd->fifo_list.next);
		ddso_remove_request(dd, rq);
		list_add_tail(&rq->queuelist, &dd->dispatch);
		count++;
	}

	dd->batching = count;
}

static u8 ddso_choose_target(const struct ddso_data *dd, u64 variance)
{
	if (!list_empty(&dd->dispatch))
		return DDSO_BATCH;

	if (dd->queued >= 8 && variance > (1 << 16)) {
		return DDSO_BATCH;
	}

	else if (variance > DDSO_VARIANCE_HIGH)
		return DDSO_SSTF;

	else if (variance < DDSO_VARIANCE_LOW)
		return DDSO_FIFO;

	return dd->current_algo;
}

static void ddso_update_mode(struct ddso_data *dd, u64 variance)
{
	u8 target = ddso_choose_target(dd, variance);

	if (target != dd->current_algo) {
		dd->stable_counter++;
		if (dd->stable_counter >= DDSO_STABLE_THRESHOLD) {
			if (time_after(jiffies, dd->last_switch_time + msecs_to_jiffies(50))) {
				dd->current_algo = target;
				dd->stable_counter = 0;
				dd->last_switch_time = jiffies;
				trace_ddso_switch(target, variance, dd->queued);
			}
		}
	} else {
		if (dd->stable_counter > 0)
			dd->stable_counter--;
	}
}

static void ddso_insert_request(struct ddso_data *dd, struct request *rq,
				 blk_insert_t flags)
{
	ddso_account_seek_sample(dd, rq);

	rq->elv.priv[0] = (void *)1;
	rq->fifo_time = jiffies;
	elv_rb_add(&dd->sort_list, rq);

	if (flags & BLK_MQ_INSERT_AT_HEAD)
		list_add(&rq->queuelist, &dd->fifo_list);
	else
		list_add_tail(&rq->queuelist, &dd->fifo_list);

	dd->queued++;
}

static int ddso_init_hctx(struct blk_mq_hw_ctx *hctx, unsigned int hctx_idx)
{
	(void)hctx;
	(void)hctx_idx;

	return 0;
}

static void ddso_prepare_request(struct request *rq)
{
	rq->elv.priv[0] = NULL;
}

static void ddso_finish_request(struct request *rq)
{
	if (!rq->elv.priv[0])
		return;

	rq->elv.priv[0] = NULL;
}

static bool ddso_has_work(struct blk_mq_hw_ctx *hctx)
{
	struct ddso_data *dd = hctx->queue->elevator->elevator_data;

	return !list_empty_careful(&dd->dispatch) ||
		!list_empty_careful(&dd->fifo_list);
}

static int ddso_init_sched(struct request_queue *q, struct elevator_type *e)
{
	struct ddso_data *dd;
	struct elevator_queue *eq;
	int ret = -ENOMEM;

	eq = elevator_alloc(q, e);
	if (!eq)
		return ret;

	dd = kzalloc_node(sizeof(*dd), GFP_KERNEL, q->node);
	if (!dd)
		goto put_eq;

	INIT_LIST_HEAD(&dd->fifo_list);
	INIT_LIST_HEAD(&dd->dispatch);
	dd->sort_list = RB_ROOT;
	dd->current_algo = DDSO_FIFO;
	dd->last_switch_time = jiffies;
	spin_lock_init(&dd->lock);

	eq->elevator_data = dd;
	blk_queue_flag_set(QUEUE_FLAG_SQ_SCHED, q);
	q->elevator = eq;

	return 0;

put_eq:
	kobject_put(&eq->kobj);
	return ret;
}

static void ddso_exit_sched(struct elevator_queue *e)
{
	struct ddso_data *dd = e->elevator_data;

	if (!dd)
		return;

	spin_lock(&dd->lock);
	WARN_ON_ONCE(!list_empty(&dd->fifo_list));
	WARN_ON_ONCE(!list_empty(&dd->dispatch));
	WARN_ON_ONCE(!RB_EMPTY_ROOT(&dd->sort_list));
	WARN_ON_ONCE(dd->queued != 0);
	spin_unlock(&dd->lock);

	kfree(dd);
}

static void ddso_insert_requests(struct blk_mq_hw_ctx *hctx,
				 struct list_head *list,
				 blk_insert_t flags)
{
	struct ddso_data *dd = hctx->queue->elevator->elevator_data;

	spin_lock(&dd->lock);
	while (!list_empty(list)) {
		struct request *rq;

		rq = list_first_entry(list, struct request, queuelist);
		list_del_init(&rq->queuelist);
		ddso_insert_request(dd, rq, flags);
	}
	spin_unlock(&dd->lock);
}

static struct request *ddso_dispatch_request(struct blk_mq_hw_ctx *hctx)
{
	struct ddso_data *dd = hctx->queue->elevator->elevator_data;
	struct request *rq = NULL;
	u64 variance;
	u64 latency_us;
	u8 algo_used;

	spin_lock(&dd->lock);

	if (!list_empty(&dd->dispatch)) {
		rq = list_first_entry(&dd->dispatch, struct request, queuelist);
		list_del_init(&rq->queuelist);
		dd->batching--;
		algo_used = DDSO_BATCH;
		goto selected;
	}

	if (!dd->queued || list_empty(&dd->fifo_list)) {
		spin_unlock(&dd->lock);
		return NULL;
	}

	rq = rq_entry_fifo(dd->fifo_list.next);
	if (time_is_before_jiffies((unsigned long)rq->fifo_time +
				   DDSO_STARVATION_JIFFIES)) {
		ddso_remove_request(dd, rq);
		algo_used = DDSO_FIFO;
		goto selected;
	}

	switch (dd->current_algo) {
	case DDSO_FIFO:
		rq = rq_entry_fifo(dd->fifo_list.next);
		ddso_remove_request(dd, rq);
		algo_used = DDSO_FIFO;
		break;
	case DDSO_SSTF:
		rq = ddso_sstf_request(dd);
		if (!rq)
			rq = rq_entry_fifo(dd->fifo_list.next);
		ddso_remove_request(dd, rq);
		algo_used = DDSO_SSTF;
		break;
	case DDSO_BATCH:
		ddso_fill_batch(dd);
		if (list_empty(&dd->dispatch)) {
			spin_unlock(&dd->lock);
			return NULL;
		}
		rq = list_first_entry(&dd->dispatch, struct request, queuelist);
		list_del_init(&rq->queuelist);
		dd->batching--;
		algo_used = DDSO_BATCH;
		break;
	default:
		rq = rq_entry_fifo(dd->fifo_list.next);
		ddso_remove_request(dd, rq);
		algo_used = DDSO_FIFO;
		break;
	}

selected:
	dd->queued--;
	dd->last_dispatch_pos = blk_rq_pos(rq);
	dd->has_dispatch_pos = true;

	latency_us = jiffies_to_usecs(jiffies - rq->fifo_time);
	trace_ddso_dispatch(algo_used, latency_us, dd->queued);

	variance = ddso_compute_variance(dd);
	ddso_update_mode(dd, variance);

	spin_unlock(&dd->lock);

	return rq;
}

static struct elevator_type ddso_mq = {
	.ops = {
		.insert_requests	= ddso_insert_requests,
		.dispatch_request	= ddso_dispatch_request,
		.prepare_request	= ddso_prepare_request,
		.finish_request		= ddso_finish_request,
		.next_request		= elv_rb_latter_request,
		.former_request		= elv_rb_former_request,
		.has_work		= ddso_has_work,
		.init_sched		= ddso_init_sched,
		.exit_sched		= ddso_exit_sched,
		.init_hctx		= ddso_init_hctx,
	},
	.elevator_name		= "ddso",
	.elevator_owner		= THIS_MODULE,
};

static int __init ddso_init(void)
{
	return elv_register(&ddso_mq);
}

static void __exit ddso_exit(void)
{
	elv_unregister(&ddso_mq);
}

module_init(ddso_init);
module_exit(ddso_exit);

MODULE_ALIAS("ddso-iosched");
MODULE_LICENSE("GPL");
MODULE_AUTHOR("DDSO");
MODULE_DESCRIPTION("Dynamic Disk Scheduling Optimizer");
